import hashlib
from typing import Annotated

from fastapi import APIRouter, File, Response, UploadFile, status
from sqlalchemy import select

from app.api.schemas import DocumentOut
from app.core.deps import SessionDep, SettingsDep, StorageDep
from app.core.errors import NotFoundError, PayloadTooLargeError, UnsupportedMediaError
from app.core.logging import get_logger
from app.db.models import Document, Job

router = APIRouter(prefix="/documents", tags=["documents"])
log = get_logger(__name__)

PDF_MAGIC = b"%PDF-"


@router.post("", status_code=status.HTTP_202_ACCEPTED, response_model=DocumentOut)
async def upload(
    session: SessionDep,
    settings: SettingsDep,
    storage: StorageDep,
    file: Annotated[UploadFile, File()],
) -> Document:
    data = await file.read()

    max_bytes = settings.max_upload_mb * 1024 * 1024
    if len(data) > max_bytes:
        raise PayloadTooLargeError(f"The file is larger than {settings.max_upload_mb} MB.")
    if not data.startswith(PDF_MAGIC):
        raise UnsupportedMediaError("Only PDF files can be indexed.")

    content_hash = hashlib.sha256(data).hexdigest()

    # Same bytes already ingested: hand back the existing document, embed nothing.
    existing = await session.scalar(select(Document).where(Document.content_hash == content_hash))
    if existing is not None:
        log.info("upload_duplicate", document_id=existing.id, filename=file.filename)
        return existing

    await storage.put(content_hash, data)

    document = Document(
        filename=file.filename or "document.pdf",
        content_hash=content_hash,
        storage_key=content_hash,
        status="pending",
        byte_size=len(data),
    )
    session.add(document)
    await session.flush()
    session.add(Job(document_id=document.id, status="pending"))
    # Document row and its job are committed together, so a queued job always
    # has a document and a document is never silently left unqueued.
    await session.commit()

    log.info("upload_accepted", document_id=document.id, bytes=len(data))
    return document


@router.get("", response_model=list[DocumentOut])
async def list_documents(session: SessionDep) -> list[Document]:
    result = await session.scalars(select(Document).order_by(Document.created_at.desc()))
    return list(result)


@router.get("/{document_id}", response_model=DocumentOut)
async def get_document(document_id: str, session: SessionDep) -> Document:
    document = await session.get(Document, document_id)
    if document is None:
        raise NotFoundError("No document with that id.")
    return document


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(document_id: str, session: SessionDep, storage: StorageDep) -> Response:
    document = await session.get(Document, document_id)
    if document is None:
        raise NotFoundError("No document with that id.")

    storage_key = document.storage_key
    await session.delete(document)  # chunks and jobs cascade
    await session.commit()
    await storage.delete(storage_key)

    log.info("document_deleted", document_id=document_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
