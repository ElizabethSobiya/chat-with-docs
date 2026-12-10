import hashlib

import pytest
from sqlalchemy import func, select

from app.db.models import Chunk, Document, Job
from app.ingestion.worker import claim_job, run_job
from tests.fixtures.make_pdfs import loan_agreement

pytestmark = pytest.mark.integration


async def _queue(session, storage, data=None):  # type: ignore[no-untyped-def]
    data = data or loan_agreement()
    content_hash = hashlib.sha256(data).hexdigest()
    await storage.put(content_hash, data)
    document = Document(
        filename="loan.pdf",
        content_hash=content_hash,
        storage_key=content_hash,
        byte_size=len(data),
    )
    session.add(document)
    await session.flush()
    job = Job(document_id=document.id)
    session.add(job)
    await session.commit()
    return document, job


async def test_claiming_a_job_marks_both_rows_processing(session, settings, storage, monkeypatch):
    document, _ = await _queue(session, storage)

    job = await claim_job(session)

    assert job is not None
    assert job.status == "processing"
    assert job.attempts == 1
    await session.refresh(document)
    assert document.status == "processing"


async def test_an_empty_queue_claims_nothing(session):
    assert await claim_job(session) is None


async def test_a_successful_run_marks_the_document_ready(
    session, settings, storage, embedder, monkeypatch
):
    from app.providers import registry

    monkeypatch.setattr(registry, "storage", lambda: storage)
    monkeypatch.setattr(registry, "embedder", lambda: embedder)

    document, _ = await _queue(session, storage)
    job = await claim_job(session)
    assert job is not None

    await run_job(session, job, settings)

    await session.refresh(document)
    assert job.status == "done"
    assert document.status == "ready"
    assert await session.scalar(select(func.count()).select_from(Chunk)) > 0


async def test_a_failure_is_retried_then_gives_up(session, settings, storage, monkeypatch):
    from app.providers import registry

    class Exploding:
        model = "boom"
        dim = 1536

        async def embed(self, texts: list[str]) -> list[list[float]]:
            raise RuntimeError("embedding provider is down")

    monkeypatch.setattr(registry, "storage", lambda: storage)
    monkeypatch.setattr(registry, "embedder", Exploding)

    document, _ = await _queue(session, storage)

    for _ in range(settings.worker_max_attempts):
        job = await claim_job(session)
        assert job is not None
        await run_job(session, job, settings)

    await session.refresh(document)
    assert job.status == "failed"
    assert document.status == "failed"
    assert document.error and "down" in document.error
    # A readable failure, and no half-written chunks left behind.
    assert await session.scalar(select(func.count()).select_from(Chunk)) == 0
