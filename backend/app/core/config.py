from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://docs:docs@localhost:5432/docs"
    log_level: str = "INFO"

    # Providers. Fakes keep the app runnable without any API key.
    embedder: Literal["openai", "fake"] = "openai"
    chat_provider: Literal["openai", "fake"] = "openai"
    openai_api_key: str = ""
    cohere_api_key: str = ""

    chat_model: str = "gpt-4o-mini"
    small_model: str = "gpt-4o-mini"
    embedding_model: str = "text-embedding-3-small"
    embedding_dim: int = 1536

    # Ingestion caps. Bound the cost of a single upload.
    max_upload_mb: int = 25
    max_pages: int = 300
    storage_dir: str = "./storage"
    embed_batch_size: int = 100
    worker_max_attempts: int = 3
    worker_poll_seconds: float = 2.0
    contextual_chunks: bool = False

    # Chunking, in tokens.
    chunk_target_tokens: int = 500
    chunk_max_tokens: int = 800
    chunk_overlap_ratio: float = 0.15

    # Retrieval.
    retrieval_mode: Literal["dense", "hybrid"] = "hybrid"
    reranker: Literal["none", "cohere"] = "none"
    top_k_dense: int = 30
    top_k_keyword: int = 30
    top_k_final: int = 6
    rrf_k: int = 60
    # Cosine similarity floor when not reranking; rerank score floor when reranking.
    dense_threshold: float = 0.25
    rerank_threshold: float = 0.30

    # Query and answer budgets.
    max_question_chars: int = 1000
    context_token_budget: int = 3000
    max_answer_tokens: int = 500
    max_history_turns: int = 3
    history_turn_tokens: int = 300

    # USD per 1M tokens, for the cost estimate written to query_traces.
    cost_per_1m_input: float = 0.15
    cost_per_1m_output: float = 0.60
    cost_per_1m_embedding: float = 0.02


@lru_cache
def get_settings() -> Settings:
    return Settings()
