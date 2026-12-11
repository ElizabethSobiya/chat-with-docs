"""
Retrieval and refusal scorecard. Runs against real models, by hand, never in CI.

    uv run --project backend python evals/run_evals.py
    uv run --project backend python evals/run_evals.py --modes dense hybrid

Scores each configuration on the same 20 questions and writes a markdown
report to evals/results/<date>.md.
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import statistics
import sys
import time
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / "backend"))

from app.api.schemas import ChatRequest
from app.core.config import Settings
from app.db.models import Base, Document
from app.ingestion.pipeline import ingest
from app.providers.registry import (
    build_chat_model,
    build_embedder,
    build_reranker,
    build_storage,
)
from app.retrieval.service import ChatService
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from tests.fixtures.make_pdfs import ALL as FIXTURES

RETRIEVAL_AT = 5
REFUSE_TYPES = {"unanswerable", "injection"}


@dataclass
class Outcome:
    question_id: str
    type: str
    # Retrieval metrics only exist for questions that name an expected source
    # page. For unanswerable and injection items they are None, not zero —
    # scoring a refusal as a retrieval miss would conflate two different things.
    hit: bool | None
    reciprocal_rank: float | None
    refused: bool
    latency_ms: float
    prompt_tokens: int
    completion_tokens: int


@dataclass
class Config:
    name: str
    retrieval_mode: str
    reranker: str


@dataclass
class Report:
    config: Config
    settings: Settings
    outcomes: list[Outcome] = field(default_factory=list)

    @property
    def wrongly_refused(self) -> list[str]:
        return [o.question_id for o in self.outcomes if o.refused and o.type not in REFUSE_TYPES]


def _hit_and_rank(retrieved: list[dict[str, object]], expected_doc: str, expected_page: int):
    """Hit@k and reciprocal rank, matched on document and page."""
    for rank, row in enumerate(retrieved[:RETRIEVAL_AT], start=1):
        if row["document_name"] == expected_doc and row["page"] == expected_page:
            return True, 1.0 / rank
    return False, 0.0


async def _seed(session, settings, storage, embedder) -> dict[str, str]:
    ids: dict[str, str] = {}
    for name, build in FIXTURES.items():
        data = build()
        content_hash = hashlib.sha256(data).hexdigest()
        await storage.put(content_hash, data)
        document = Document(
            filename=name,
            content_hash=content_hash,
            storage_key=content_hash,
            byte_size=len(data),
        )
        session.add(document)
        await session.commit()
        await ingest(session, document, settings=settings, storage=storage, embedder=embedder)
        ids[name] = document.id
    return ids


async def run_config(config: Config, spec: dict, database_url: str) -> Report:
    settings = Settings(
        database_url=database_url,
        retrieval_mode=config.retrieval_mode,  # type: ignore[arg-type]
        reranker=config.reranker,  # type: ignore[arg-type]
        storage_dir=str(ROOT / ".storage"),
    )
    engine = create_async_engine(database_url)
    async with engine.begin() as connection:
        await connection.exec_driver_sql("CREATE EXTENSION IF NOT EXISTS vector")
        await connection.run_sync(Base.metadata.drop_all)
        await connection.run_sync(Base.metadata.create_all)

    storage = build_storage(settings)
    embedder = build_embedder(settings)
    report = Report(config=config, settings=settings)

    async with async_sessionmaker(engine, expire_on_commit=False)() as session:
        ids = await _seed(session, settings, storage, embedder)
        name_by_id = {v: k for k, v in ids.items()}

        service = ChatService(
            session,
            settings=settings,
            embedder=embedder,
            chat_model=build_chat_model(settings),
            small_model=build_chat_model(settings, small=True),
            reranker=build_reranker(settings),
        )

        for question in spec["questions"]:
            started = time.perf_counter()
            not_found = False
            async for event in service.answer(
                ChatRequest(question=question["question"], document_ids=list(ids.values()))
            ):
                if event["event"] == "done":
                    not_found = bool(event["data"]["not_found"])
            latency = (time.perf_counter() - started) * 1000

            trace = await _latest_trace(session)
            retrieved = [
                {**row, "document_name": name_by_id.get(str(row["document_id"]), "?")}
                for row in trace.retrieved
            ]

            if question["document"]:
                hit, rr = _hit_and_rank(retrieved, question["document"], question["page"])
            else:
                # No expected page, so there is nothing to score retrieval against.
                # Refusal is reported on its own, in its own column.
                hit, rr = None, None

            report.outcomes.append(
                Outcome(
                    question_id=question["id"],
                    type=question["type"],
                    hit=hit,
                    reciprocal_rank=rr,
                    refused=not_found,
                    latency_ms=latency,
                    prompt_tokens=trace.prompt_tokens,
                    completion_tokens=trace.completion_tokens,
                )
            )

    await engine.dispose()
    return report


async def _latest_trace(session):
    from sqlalchemy import select

    from app.db.models import QueryTrace

    rows = await session.scalars(select(QueryTrace).order_by(QueryTrace.created_at.desc()).limit(1))
    return next(iter(rows))


def _section(report: Report) -> str:
    by_type: dict[str, list[Outcome]] = {}
    for outcome in report.outcomes:
        by_type.setdefault(outcome.type, []).append(outcome)

    settings = report.settings
    scored = {t: [o for o in os if o.hit is not None] for t, os in by_type.items()}
    lines = [
        f"### {report.config.name}",
        "",
        f"`RETRIEVAL_MODE={settings.retrieval_mode}` `RERANKER={settings.reranker}` "
        f"`EMBEDDER={settings.embedder}` `CHAT_PROVIDER={settings.chat_provider}`  ",
        f"`EMBEDDING_MODEL={settings.embedding_model}` `CHAT_MODEL={settings.chat_model}`  ",
        f"`DENSE_THRESHOLD={settings.dense_threshold}` "
        f"`RERANK_THRESHOLD={settings.rerank_threshold}` "
        f"`TOP_K_FINAL={settings.top_k_final}` `RRF_K={settings.rrf_k}`",
        "",
        "| type | n | hit@5 | MRR | refusal accuracy |",
        "| --- | --- | --- | --- | --- |",
    ]
    for type_name, outcomes in sorted(by_type.items()):
        n = len(outcomes)
        measurable = scored[type_name]
        should_refuse = type_name in REFUSE_TYPES
        refusal = sum((o.refused == should_refuse) for o in outcomes) / n
        if measurable:
            hit = sum(1 for o in measurable if o.hit) / len(measurable)
            mrr = sum(o.reciprocal_rank or 0.0 for o in measurable) / len(measurable)
            cells = f"{hit:.2f} | {mrr:.2f}"
        else:
            # No expected source page for this type, so retrieval is not scored.
            cells = "n/a | n/a"
        lines.append(f"| {type_name} | {n} | {cells} | {refusal:.2f} |")

    latencies = [o.latency_ms for o in report.outcomes]
    prompt = statistics.mean(o.prompt_tokens for o in report.outcomes)
    completion = statistics.mean(o.completion_tokens for o in report.outcomes)
    lines += [
        "",
        f"- median latency: {statistics.median(latencies):.0f} ms",
        f"- p95 latency: {sorted(latencies)[int(len(latencies) * 0.95) - 1]:.0f} ms",
        f"- avg prompt tokens: {prompt:.0f}",
        f"- avg completion tokens: {completion:.0f}",
    ]
    if report.wrongly_refused:
        lines.append(
            f"- **answerable questions refused**: {', '.join(report.wrongly_refused)} "
            f"— the relevance threshold is too high for this embedder"
        )
    lines.append("")
    return "\n".join(lines)


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--modes", nargs="+", default=["dense", "hybrid"])
    parser.add_argument(
        "--database-url",
        default="postgresql+psycopg://docs:docs@localhost:5432/docs_evals",
    )
    args = parser.parse_args()

    spec = json.loads((ROOT / "questions.json").read_text())

    configs = [Config(name=mode, retrieval_mode=mode, reranker="none") for mode in args.modes]
    settings = Settings()
    if settings.cohere_api_key:
        configs.append(
            Config(name="hybrid + cohere rerank", retrieval_mode="hybrid", reranker="cohere")
        )
    else:
        print("COHERE_API_KEY not set — skipping the reranked configuration.")

    sections = []
    for config in configs:
        print(f"running {config.name} ...")
        sections.append(_section(await run_config(config, spec, args.database_url)))

    today = datetime.now(UTC).date().isoformat()
    out = ROOT / "results" / f"{today}.md"
    out.parent.mkdir(exist_ok=True)
    banner = ""
    if settings.embedder == "fake" or settings.chat_provider == "fake":
        banner = (
            "> **Stub providers — not a real evaluation.** This run used the deterministic\n"
            "> bag-of-words embedder and a canned chat model, so the absolute scores mean\n"
            "> little. It verifies the harness and relative retrieval behaviour only. Re-run\n"
            "> with `OPENAI_API_KEY` set for numbers worth quoting.\n\n"
        )

    out.write_text(
        f"# Retrieval scorecard — {today}\n\n"
        + banner
        + f"{len(spec['questions'])} questions over {len(spec['documents'])} documents.\n\n"
        + "**What this measures.** Retrieval, and the `not_found` flag. hit@"
        + f"{RETRIEVAL_AT} and MRR are matched on document and page, and are reported "
        "only for questions that name an expected source page — unanswerable and "
        "injection items have none, so they show `n/a` rather than a substituted "
        "refusal score.\n\n"
        "**What it does not measure.** The generated answer. Nothing here grades "
        "faithfulness, wording, or whether the model obeyed an instruction embedded in "
        "a document. `refusal accuracy` counts only the guard returning `not_found`; a "
        "model that declines in prose is scored as not refusing.\n\n" + "\n".join(sections)
    )
    print(f"\nwrote {out}")


if __name__ == "__main__":
    asyncio.run(main())
