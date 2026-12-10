from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

DocumentStatus = Literal["pending", "processing", "ready", "failed"]
ContentType = Literal["text", "ocr", "image_caption", "table"]


class DocumentOut(BaseModel):
    id: str
    filename: str
    status: DocumentStatus
    page_count: int | None
    image_count: int
    # Not in the brief's contract, but the UI reports "N pages are images".
    image_only_page_count: int
    byte_size: int
    error: str | None
    created_at: datetime


class CitationOut(BaseModel):
    n: int
    document_id: str
    filename: str
    page: int
    snippet: str
    content_type: ContentType


class HistoryTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    question: str = Field(min_length=1)
    document_ids: list[str] = Field(min_length=1)
    history: list[HistoryTurn] = Field(default_factory=list)
