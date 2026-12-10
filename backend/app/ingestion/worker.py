import asyncio
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.db import dispose_engine, get_sessionmaker
from app.core.logging import configure_logging, get_logger
from app.db.models import Document, Job
from app.ingestion.pipeline import ingest
from app.providers import registry

log = get_logger(__name__)


async def claim_job(session: AsyncSession) -> Job | None:
    """
    Take the oldest pending job, skipping rows another worker already holds.
    SKIP LOCKED is what makes several workers safe without a broker.
    """
    job = await session.scalar(
        select(Job)
        .where(Job.status == "pending")
        .order_by(Job.created_at)
        .limit(1)
        .with_for_update(skip_locked=True)
    )
    if job is None:
        return None

    job.status = "processing"
    job.attempts += 1
    job.locked_at = datetime.now(UTC)
    document = await session.get(Document, job.document_id)
    if document is not None:
        document.status = "processing"
    await session.commit()
    return job


async def run_job(session: AsyncSession, job: Job, settings: Settings) -> None:
    document = await session.get(Document, job.document_id)
    if document is None:
        job.status = "failed"
        job.error = "The document was deleted before it could be indexed."
        await session.commit()
        return

    try:
        await ingest(
            session,
            document,
            settings=settings,
            storage=registry.storage(),
            embedder=registry.embedder(),
            small_model=registry.small_chat_model() if settings.contextual_chunks else None,
        )
        job.status = "done"
        job.error = None
        await session.commit()
    except Exception as exc:
        await session.rollback()
        await _fail(session, job, document, exc, settings)


async def _fail(
    session: AsyncSession, job: Job, document: Document, exc: Exception, settings: Settings
) -> None:
    message = str(exc) or exc.__class__.__name__
    exhausted = job.attempts >= settings.worker_max_attempts

    job.status = "failed" if exhausted else "pending"
    job.error = message
    if exhausted:
        document.status = "failed"
        document.error = message
    await session.commit()

    log.error(
        "ingest_failed",
        document_id=document.id,
        attempts=job.attempts,
        giving_up=exhausted,
        error=message,
    )


async def run_forever() -> None:
    settings = get_settings()
    configure_logging(settings.log_level)
    log.info("worker_start", poll_seconds=settings.worker_poll_seconds)
    sessionmaker = get_sessionmaker()

    try:
        while True:
            async with sessionmaker() as session:
                job = await claim_job(session)
                if job is None:
                    await asyncio.sleep(settings.worker_poll_seconds)
                    continue
                await run_job(session, job, settings)
    finally:
        await dispose_engine()
