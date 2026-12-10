import os
from collections.abc import AsyncIterator, Iterator

import pytest
import pytest_asyncio
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from testcontainers.postgres import PostgresContainer

from app.core.config import Settings
from app.db.models import Base
from app.providers.fakes import FakeChatModel, FakeEmbedder
from app.providers.local_storage import LocalStorage


@pytest.fixture(scope="session")
def postgres() -> Iterator[str]:
    if os.getenv("TEST_DATABASE_URL"):
        yield os.environ["TEST_DATABASE_URL"]
        return
    with PostgresContainer("pgvector/pgvector:pg16", driver="psycopg") as container:
        yield container.get_connection_url()


@pytest_asyncio.fixture
async def session(postgres: str) -> AsyncIterator[AsyncSession]:
    engine = create_async_engine(postgres)
    async with engine.begin() as connection:
        await connection.exec_driver_sql("CREATE EXTENSION IF NOT EXISTS vector")
        await connection.run_sync(Base.metadata.drop_all)
        await connection.run_sync(Base.metadata.create_all)

    maker = async_sessionmaker(engine, expire_on_commit=False)
    async with maker() as s:
        yield s
    await engine.dispose()


@pytest.fixture
def settings(tmp_path: object) -> Settings:
    return Settings(
        database_url="postgresql+psycopg://unused",
        embedder="fake",
        chat_provider="fake",
        storage_dir=str(tmp_path),
        # Low enough that the fake embedder's real similarities clear it.
        dense_threshold=0.15,
    )


@pytest.fixture
def embedder() -> FakeEmbedder:
    return FakeEmbedder()


@pytest.fixture
def chat_model() -> FakeChatModel:
    return FakeChatModel()


@pytest.fixture
def storage(settings: Settings) -> LocalStorage:
    return LocalStorage(settings.storage_dir)
