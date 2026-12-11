import time
from collections.abc import AsyncIterator
from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.schemas import ChatRequest, CitationOut
from app.core.config import Settings
from app.core.errors import NotFoundError, ValidationError
from app.core.logging import get_logger
from app.db.models import Document, QueryTrace
from app.ingestion.chunk import count_tokens
from app.providers.protocols import ChatModel, Embedder, Reranker
from app.retrieval import prompts
from app.retrieval.citations import validate
from app.retrieval.context import RetrievedChunk, build_context
from app.retrieval.guard import Scored, flag_injection, passes_relevance
from app.retrieval.query_cache import QueryEmbeddingCache
from app.retrieval.search import SearchHit, dense_search, hybrid_search

log = get_logger(__name__)

# Process-wide: a repeated question should not be embedded twice.
_query_cache = QueryEmbeddingCache()


@dataclass
class _Timings:
    marks: dict[str, float] = field(default_factory=dict)
    _start: float = field(default_factory=time.perf_counter)

    def mark(self, name: str) -> None:
        now = time.perf_counter()
        self.marks[name] = round((now - self._start) * 1000, 1)
        self._start = now


@dataclass
class ChatOutcome:
    trace_id: str
    not_found: bool
    low_confidence: bool
    citations: list[CitationOut]


class ChatService:
    def __init__(
        self,
        session: AsyncSession,
        *,
        settings: Settings,
        embedder: Embedder,
        chat_model: ChatModel,
        small_model: ChatModel,
        reranker: Reranker | None,
    ):
        self._session = session
        self._settings = settings
        self._embedder = embedder
        self._chat = chat_model
        self._small = small_model
        self._reranker = reranker

    async def validate_request(self, request: ChatRequest) -> list[str]:
        settings = self._settings
        if len(request.question) > settings.max_question_chars:
            raise ValidationError(
                f"The question is longer than {settings.max_question_chars} characters."
            )

        rows = await self._session.scalars(
            select(Document).where(Document.id.in_(request.document_ids))
        )
        found = {doc.id: doc for doc in rows}
        missing = [doc_id for doc_id in request.document_ids if doc_id not in found]
        if missing:
            raise NotFoundError(f"Unknown document: {missing[0]}.")

        not_ready = [doc.id for doc in found.values() if doc.status != "ready"]
        if not_ready:
            raise ValidationError("Those documents are still being indexed.")

        return flag_injection(request.question)

    async def _standalone_question(self, request: ChatRequest) -> tuple[str, str | None]:
        """Only worth a model call when there is history to resolve against."""
        if not request.history:
            return request.question, None

        turns = request.history[-self._settings.max_history_turns * 2 :]
        rendered = "\n".join(
            f"{turn.role}: {_truncate(turn.content, self._settings.history_turn_tokens)}"
            for turn in turns
        )
        completion = await self._small.complete(
            prompts.REWRITE_SYSTEM_PROMPT,
            [{"role": "user", "content": f"{rendered}\nuser: {request.question}"}],
            max_tokens=100,
        )
        rewritten = completion.text.strip() or request.question
        return rewritten, rewritten

    async def _retrieve(
        self, query: str, query_vec: list[float], ids: list[str]
    ) -> list[SearchHit]:
        settings = self._settings
        over_fetch = max(settings.top_k_dense, settings.top_k_final)

        if settings.retrieval_mode == "dense":
            return await dense_search(
                self._session, query_vec=query_vec, document_ids=ids, limit=over_fetch
            )
        return await hybrid_search(
            self._session,
            query_vec=query_vec,
            query_text=query,
            document_ids=ids,
            top_k_dense=settings.top_k_dense,
            top_k_keyword=settings.top_k_keyword,
            rrf_k=settings.rrf_k,
            limit=over_fetch,
        )

    async def _rerank(
        self, query: str, hits: list[SearchHit]
    ) -> tuple[list[RetrievedChunk], list[float]]:
        """
        Returns the final chunks and, alongside them, the scores the relevance
        guard should judge: rerank scores when reranking, else dense cosine.
        The fused RRF score is not comparable to a threshold, so it is never used
        for the guard.
        """
        settings = self._settings
        if self._reranker is None or not hits:
            top = hits[: settings.top_k_final]
            return list(top), [hit.similarity for hit in top]

        results = await self._reranker.rerank(
            query, [hit.text for hit in hits], settings.top_k_final
        )
        reranked = [
            RetrievedChunk(
                chunk_id=hits[r.index].chunk_id,
                document_id=hits[r.index].document_id,
                filename=hits[r.index].filename,
                page=hits[r.index].page,
                heading=hits[r.index].heading,
                content_type=hits[r.index].content_type,
                text=hits[r.index].text,
                score=r.score,
            )
            for r in results
        ]
        return reranked, [r.score for r in results]

    async def answer(self, request: ChatRequest) -> AsyncIterator[dict[str, object]]:
        """
        Yields SSE payloads: any number of `token`, then `citations`, then `done`.

        On not_found we stop before the LLM, so an unanswerable question costs
        one embedding call and nothing else.
        """
        timings = _Timings()
        injection_flags = await self.validate_request(request)
        timings.mark("validate")

        query, rewritten = await self._standalone_question(request)
        timings.mark("rewrite")

        query_vec = _query_cache.get(query, self._embedder.model)
        if query_vec is None:
            query_vec = (await self._embedder.embed([query]))[0]
            _query_cache.put(query, self._embedder.model, query_vec)
        timings.mark("embed")

        hits = await self._retrieve(query, query_vec, request.document_ids)
        timings.mark("search")

        chunks, guard_scores = await self._rerank(query, hits)
        timings.mark("rerank")

        threshold = (
            self._settings.rerank_threshold
            if self._reranker is not None
            else self._settings.dense_threshold
        )
        scored = [
            Scored(chunk_id=chunk.chunk_id, score=score)
            for chunk, score in zip(chunks, guard_scores, strict=True)
        ]

        if not passes_relevance(scored, threshold):
            trace_id = await self._write_trace(
                request,
                rewritten,
                chunks,
                timings,
                0,
                0,
                flags={
                    "not_found": True,
                    "injection": injection_flags,
                    "llm_called": False,
                    "threshold": threshold,
                },
                guard_scores=guard_scores,
            )
            yield {"event": "citations", "data": {"citations": []}}
            yield {
                "event": "done",
                "data": {"trace_id": trace_id, "not_found": True, "low_confidence": False},
            }
            return

        context = build_context(chunks, self._settings.context_token_budget)
        user_message = f"{context.text}\n\nQuestion: {query}"

        stream = self._chat.stream(
            prompts.ANSWER_SYSTEM_PROMPT,
            [{"role": "user", "content": user_message}],
            max_tokens=self._settings.max_answer_tokens,
        )

        pieces: list[str] = []
        async for piece in stream:
            pieces.append(piece)
            yield {"event": "token", "data": {"text": piece}}
        timings.mark("generate")

        validated = validate("".join(pieces), context.used)
        prompt_tokens, completion_tokens = stream.usage

        trace_id = await self._write_trace(
            request,
            rewritten,
            context.used,
            timings,
            prompt_tokens,
            completion_tokens,
            flags={
                "not_found": False,
                "injection": injection_flags,
                "llm_called": True,
                "low_confidence": validated.low_confidence,
                "prompt_version": prompts.ANSWER_PROMPT_VERSION,
                "threshold": threshold,
            },
            guard_scores=guard_scores[: len(context.used)],
        )

        yield {
            "event": "citations",
            "data": {"citations": [c.model_dump() for c in validated.citations]},
        }
        yield {
            "event": "done",
            "data": {
                "trace_id": trace_id,
                "not_found": False,
                "low_confidence": validated.low_confidence,
            },
        }

    async def _write_trace(
        self,
        request: ChatRequest,
        rewritten: str | None,
        chunks: list[RetrievedChunk],
        timings: _Timings,
        prompt_tokens: int,
        completion_tokens: int,
        *,
        flags: dict[str, object],
        guard_scores: list[float] | None = None,
    ) -> str:
        settings = self._settings
        cost = (
            prompt_tokens / 1_000_000 * settings.cost_per_1m_input
            + completion_tokens / 1_000_000 * settings.cost_per_1m_output
        )
        trace = QueryTrace(
            question=request.question,
            rewritten_question=rewritten,
            document_ids=list(request.document_ids),
            # `score` is the ranking score (RRF when hybrid, cosine when dense),
            # which is not comparable to a threshold. `guard_score` is what the
            # relevance guard actually judged, so a refusal can be explained.
            retrieved=[
                {
                    "chunk_id": chunk.chunk_id,
                    "document_id": chunk.document_id,
                    "page": chunk.page,
                    "score": round(chunk.score, 6),
                    "guard_score": round(guard_scores[i], 6) if guard_scores else None,
                }
                for i, chunk in enumerate(chunks)
            ],
            latency_ms=timings.marks,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            estimated_cost_usd=round(cost, 8),
            flags=flags,
        )
        self._session.add(trace)
        await self._session.commit()

        log.info(
            "chat_answered",
            trace_id=trace.id,
            chunks=len(chunks),
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            estimated_cost_usd=round(cost, 8),
            **{k: v for k, v in flags.items() if k != "injection"},
        )
        return trace.id


def _truncate(text: str, max_tokens: int) -> str:
    if count_tokens(text) <= max_tokens:
        return text
    words = text.split()
    while words and count_tokens(" ".join(words)) > max_tokens:
        words.pop()
    return " ".join(words)
