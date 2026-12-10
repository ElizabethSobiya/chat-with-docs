from functools import lru_cache

from app.core.config import Settings, get_settings
from app.providers.fakes import FakeChatModel, FakeEmbedder
from app.providers.local_storage import LocalStorage
from app.providers.openai_chat import OpenAIChatModel
from app.providers.openai_embedder import OpenAIEmbedder
from app.providers.protocols import ChatModel, Embedder, Reranker, Storage


def build_embedder(settings: Settings) -> Embedder:
    if settings.embedder == "fake":
        return FakeEmbedder(dim=settings.embedding_dim)
    return OpenAIEmbedder(
        api_key=settings.openai_api_key,
        model=settings.embedding_model,
        dim=settings.embedding_dim,
        batch_size=settings.embed_batch_size,
    )


def build_chat_model(settings: Settings, *, small: bool = False) -> ChatModel:
    if settings.chat_provider == "fake":
        return FakeChatModel()
    model = settings.small_model if small else settings.chat_model
    return OpenAIChatModel(api_key=settings.openai_api_key, model=model)


def build_reranker(settings: Settings) -> Reranker | None:
    if settings.reranker != "cohere":
        return None
    from app.providers.cohere_reranker import CohereReranker

    return CohereReranker(api_key=settings.cohere_api_key)


def build_storage(settings: Settings) -> Storage:
    return LocalStorage(settings.storage_dir)


@lru_cache
def embedder() -> Embedder:
    return build_embedder(get_settings())


@lru_cache
def chat_model() -> ChatModel:
    return build_chat_model(get_settings())


@lru_cache
def small_chat_model() -> ChatModel:
    return build_chat_model(get_settings(), small=True)


@lru_cache
def reranker() -> Reranker | None:
    return build_reranker(get_settings())


@lru_cache
def storage() -> Storage:
    return build_storage(get_settings())
