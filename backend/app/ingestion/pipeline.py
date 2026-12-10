from dataclasses import dataclass

from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.logging import get_logger
from app.db.models import Chunk, Document
from app.ingestion.chunk import TextChunk, chunk_document
from app.ingestion.parse import PyMuPDFParser
from app.providers.protocols import ChatModel, Embedder, Parser, Storage

log = get_logger(__name__)

CONTEXT_PROMPT = (
    "Give a one-sentence description of what this excerpt is about, "
    "for use as a search prefix. Reply with the sentence only."
)


class TooManyPagesError(Exception):
    pass


@dataclass
class IngestResult:
    chunks: int
    pages: int
    embedding_tokens: int


async def ingest(
    session: AsyncSession,
    document: Document,
    *,
    settings: Settings,
    storage: Storage,
    embedder: Embedder,
    parser: Parser | None = None,
    small_model: ChatModel | None = None,
) -> IngestResult:
    """
    Parse, chunk, embed and store one document.

    The write is a single transaction that first deletes any chunks already
    present, so re-running a job can never duplicate rows.
    """
    parser = parser or PyMuPDFParser()

    data = await storage.get(document.storage_key)
    parsed = parser.parse(data)

    if parsed.page_count > settings.max_pages:
        raise TooManyPagesError(
            f"{parsed.page_count} pages exceeds the {settings.max_pages} page limit."
        )

    chunks = chunk_document(
        parsed,
        target_tokens=settings.chunk_target_tokens,
        max_tokens=settings.chunk_max_tokens,
        overlap_ratio=settings.chunk_overlap_ratio,
    )

    prefixes = await _context_prefixes(chunks, settings=settings, small_model=small_model)
    texts = [_embed_text(chunk, prefix) for chunk, prefix in zip(chunks, prefixes, strict=True)]
    vectors = await embedder.embed(texts) if texts else []

    await session.execute(delete(Chunk).where(Chunk.document_id == document.id))
    session.add_all(
        [
            Chunk(
                document_id=document.id,
                ordinal=chunk.ordinal,
                page=chunk.page,
                heading=chunk.heading,
                content_type="text",
                text=chunk.text,
                context_prefix=prefix,
                token_count=chunk.token_count,
                embedding=vector,
                embedding_model=embedder.model,
            )
            for chunk, prefix, vector in zip(chunks, prefixes, vectors, strict=True)
        ]
    )

    document.status = "ready"
    document.page_count = parsed.page_count
    document.image_count = parsed.image_count
    document.image_only_page_count = parsed.image_only_page_count
    document.error = None
    await session.commit()

    embedding_tokens = sum(chunk.token_count for chunk in chunks)
    log.info(
        "ingest_complete",
        document_id=document.id,
        pages=parsed.page_count,
        chunks=len(chunks),
        image_only_pages=parsed.image_only_page_count,
        embedding_tokens=embedding_tokens,
        estimated_cost_usd=round(embedding_tokens / 1_000_000 * settings.cost_per_1m_embedding, 6),
    )
    return IngestResult(
        chunks=len(chunks), pages=parsed.page_count, embedding_tokens=embedding_tokens
    )


async def _context_prefixes(
    chunks: list[TextChunk], *, settings: Settings, small_model: ChatModel | None
) -> list[str | None]:
    """
    One short description per chunk, prepended before embedding so an excerpt
    carries its own context. Off by default: it costs a model call per chunk.
    """
    if not settings.contextual_chunks or small_model is None:
        return [None] * len(chunks)

    prefixes: list[str | None] = []
    for chunk in chunks:
        completion = await small_model.complete(
            CONTEXT_PROMPT, [{"role": "user", "content": chunk.text}], max_tokens=60
        )
        prefixes.append(completion.text.strip() or None)
    return prefixes


def _embed_text(chunk: TextChunk, prefix: str | None) -> str:
    head = " / ".join(part for part in (prefix, chunk.heading) if part)
    return f"{head}\n\n{chunk.text}" if head else chunk.text
