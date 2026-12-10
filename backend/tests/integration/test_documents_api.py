import pytest
from httpx import ASGITransport, AsyncClient

from app.core.config import Settings, get_settings
from app.core.db import get_session
from app.main import create_app
from app.providers import registry
from app.providers.fakes import FakeEmbedder
from tests.fixtures.make_pdfs import loan_agreement

pytestmark = pytest.mark.integration


@pytest.fixture
def client(session, settings, storage):  # type: ignore[no-untyped-def]
    app = create_app()
    app.dependency_overrides[get_session] = lambda: session
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[registry.storage] = lambda: storage
    app.dependency_overrides[registry.embedder] = FakeEmbedder
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")


async def test_upload_accepts_a_pdf_and_queues_it(client):
    async with client as http:
        response = await http.post(
            "/documents", files={"file": ("loan.pdf", loan_agreement(), "application/pdf")}
        )

    assert response.status_code == 202
    body = response.json()
    assert body["status"] == "pending"
    assert body["filename"] == "loan.pdf"


async def test_uploading_the_same_bytes_twice_returns_the_existing_document(client):
    data = loan_agreement()
    async with client as http:
        first = await http.post("/documents", files={"file": ("a.pdf", data, "application/pdf")})
        second = await http.post("/documents", files={"file": ("b.pdf", data, "application/pdf")})

        listing = await http.get("/documents")

    assert first.json()["id"] == second.json()["id"]
    # The second upload must not create a second row, or we would embed twice.
    assert len(listing.json()) == 1


async def test_a_non_pdf_is_rejected_with_the_error_envelope(client):
    async with client as http:
        response = await http.post(
            "/documents", files={"file": ("notes.txt", b"just text", "text/plain")}
        )

    assert response.status_code == 415
    assert response.json()["error"]["code"] == "unsupported_media_type"


async def test_a_file_over_the_size_cap_is_rejected(session, settings, storage):
    settings = Settings(**{**settings.model_dump(), "max_upload_mb": 0})
    app = create_app()
    app.dependency_overrides[get_session] = lambda: session
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[registry.storage] = lambda: storage

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as http:
        response = await http.post(
            "/documents", files={"file": ("loan.pdf", loan_agreement(), "application/pdf")}
        )

    assert response.status_code == 413
    assert response.json()["error"]["code"] == "payload_too_large"


async def test_fetching_an_unknown_document_uses_the_error_envelope(client):
    async with client as http:
        response = await http.get("/documents/does-not-exist")

    assert response.status_code == 404
    assert response.json() == {
        "error": {"code": "not_found", "message": "No document with that id."}
    }


async def test_delete_removes_the_document_and_its_file(client, tmp_path):
    async with client as http:
        created = await http.post(
            "/documents", files={"file": ("loan.pdf", loan_agreement(), "application/pdf")}
        )
        assert list(tmp_path.iterdir()), "the upload should have been written to storage"

        deleted = await http.delete(f"/documents/{created.json()['id']}")
        listing = await http.get("/documents")

    assert deleted.status_code == 204
    assert listing.json() == []
    assert list(tmp_path.iterdir()) == []
