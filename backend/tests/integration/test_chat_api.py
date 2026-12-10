import pytest
from httpx import ASGITransport, AsyncClient

from app.api.schemas import ChatRequest
from app.core.config import get_settings
from app.core.db import get_session
from app.main import create_app
from app.providers import registry
from tests.fixtures.make_pdfs import loan_agreement
from tests.integration.test_chat import _ingest

pytestmark = pytest.mark.integration


@pytest.fixture
def client(session, settings, storage, embedder, chat_model):  # type: ignore[no-untyped-def]
    app = create_app()
    app.dependency_overrides[get_session] = lambda: session
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[registry.storage] = lambda: storage
    app.dependency_overrides[registry.embedder] = lambda: embedder
    app.dependency_overrides[registry.chat_model] = lambda: chat_model
    app.dependency_overrides[registry.small_chat_model] = lambda: chat_model
    app.dependency_overrides[registry.reranker] = lambda: None
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")


def _events(body: str) -> list[str]:
    return [
        line.removeprefix("event: ") for line in body.splitlines() if line.startswith("event: ")
    ]


async def test_chat_streams_sse_in_the_documented_order(
    client, session, settings, storage, embedder
):
    document = await _ingest(session, storage, embedder, settings, "loan.pdf", loan_agreement())

    async with client as http:
        response = await http.post(
            "/chat",
            json=ChatRequest(
                question="What is the facility reference?", document_ids=[document.id]
            ).model_dump(),
        )

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    names = _events(response.text)
    assert names[-2:] == ["citations", "done"]
    assert set(names[:-2]) == {"token"}


async def test_chat_rejects_an_unknown_document_with_the_error_envelope(client):
    async with client as http:
        response = await http.post("/chat", json={"question": "anything", "document_ids": ["nope"]})

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


async def test_chat_requires_at_least_one_document(client):
    async with client as http:
        response = await http.post("/chat", json={"question": "anything", "document_ids": []})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


async def test_chat_rejects_a_document_that_is_still_indexing(client, session, storage):
    import hashlib

    from app.db.models import Document

    data = loan_agreement()
    content_hash = hashlib.sha256(data).hexdigest()
    await storage.put(content_hash, data)
    document = Document(
        filename="loan.pdf",
        content_hash=content_hash,
        storage_key=content_hash,
        status="processing",
        byte_size=len(data),
    )
    session.add(document)
    await session.commit()

    async with client as http:
        response = await http.post(
            "/chat", json={"question": "anything", "document_ids": [document.id]}
        )

    assert response.status_code == 422
    assert "still being indexed" in response.json()["error"]["message"]
