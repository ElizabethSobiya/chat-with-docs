import asyncio

from openai import AsyncOpenAI

from app.core.logging import get_logger

log = get_logger(__name__)


class OpenAIEmbedder:
    def __init__(self, api_key: str, model: str, dim: int, batch_size: int = 100):
        self._client = AsyncOpenAI(api_key=api_key)
        self.model = model
        self.dim = dim
        self._batch_size = batch_size

    async def embed(self, texts: list[str]) -> list[list[float]]:
        out: list[list[float]] = []
        for start in range(0, len(texts), self._batch_size):
            batch = texts[start : start + self._batch_size]
            out.extend(await self._embed_batch(batch))
        return out

    async def _embed_batch(self, batch: list[str], attempts: int = 4) -> list[list[float]]:
        for attempt in range(attempts):
            try:
                response = await self._client.embeddings.create(model=self.model, input=batch)
                return [item.embedding for item in response.data]
            except Exception as exc:
                if attempt == attempts - 1:
                    raise
                delay = 2**attempt
                log.warning("embed_retry", attempt=attempt + 1, delay=delay, error=str(exc))
                await asyncio.sleep(delay)
        raise RuntimeError("unreachable")
