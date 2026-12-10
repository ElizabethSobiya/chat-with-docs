import pytest
from sqlalchemy import func, select

from app.db.models import Chunk, Document
from app.ingestion.pipeline import ingest
from tests.fixtures.make_pdfs import handbook, loan_agreement, scanned_report

pytestmark = pytest.mark.integration


async def _store(session, storage, name, data):  # type: ignore[no-untyped-def]
    import hashlib

    content_hash = hashlib.sha256(data).hexdigest()
    await storage.put(content_hash, data)
    document = Document(
        filename=name, content_hash=content_hash, storage_key=content_hash, byte_size=len(data)
    )
    session.add(document)
    await session.commit()
    return document


async def test_ingestion_populates_chunks_and_marks_the_document_ready(
    session, settings, storage, embedder
):
    document = await _store(session, storage, "loan.pdf", loan_agreement())

    result = await ingest(session, document, settings=settings, storage=storage, embedder=embedder)

    assert result.chunks > 0
    assert document.status == "ready"
    assert document.page_count == 3
    count = await session.scalar(
        select(func.count()).select_from(Chunk).where(Chunk.document_id == document.id)
    )
    assert count == result.chunks


async def test_re_running_a_job_does_not_duplicate_chunks(session, settings, storage, embedder):
    document = await _store(session, storage, "loan.pdf", loan_agreement())

    first = await ingest(session, document, settings=settings, storage=storage, embedder=embedder)
    second = await ingest(session, document, settings=settings, storage=storage, embedder=embedder)

    total = await session.scalar(
        select(func.count()).select_from(Chunk).where(Chunk.document_id == document.id)
    )
    assert first.chunks == second.chunks == total


async def test_counts_image_only_pages(session, settings, storage, embedder):
    document = await _store(session, storage, "scan.pdf", scanned_report())

    await ingest(session, document, settings=settings, storage=storage, embedder=embedder)

    assert document.page_count == 2
    assert document.image_only_page_count == 1


async def test_chunks_keep_the_page_the_text_came_from(session, settings, storage, embedder):
    document = await _store(session, storage, "loan.pdf", loan_agreement())

    await ingest(session, document, settings=settings, storage=storage, embedder=embedder)

    rows = await session.scalars(select(Chunk).where(Chunk.document_id == document.id))
    by_page = {chunk.page: chunk.text for chunk in rows}
    # The exact-term trap is planted on page 2 and must stay there.
    assert "LN-48213" in by_page[2]


async def test_deleting_a_document_removes_its_chunks(session, settings, storage, embedder):
    document = await _store(session, storage, "handbook.pdf", handbook())
    await ingest(session, document, settings=settings, storage=storage, embedder=embedder)

    await session.delete(document)
    await session.commit()

    remaining = await session.scalar(select(func.count()).select_from(Chunk))
    assert remaining == 0
