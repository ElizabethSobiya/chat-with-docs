from collections.abc import AsyncIterator
from typing import Any

from openai import AsyncOpenAI

from app.providers.protocols import Completion


class _OpenAIStream:
    """Wraps the SSE stream so usage is readable once it finishes."""

    def __init__(self, client: AsyncOpenAI, model: str, kwargs: dict[str, Any]):
        self._client = client
        self._model = model
        self._kwargs = kwargs
        self._iterator: AsyncIterator[str] | None = None
        self._usage = (0, 0)

    def __aiter__(self) -> "_OpenAIStream":
        return self

    async def __anext__(self) -> str:
        if self._iterator is None:
            self._iterator = self._run()
        return await self._iterator.__anext__()

    async def _run(self) -> AsyncIterator[str]:
        stream = await self._client.chat.completions.create(
            model=self._model, stream=True, stream_options={"include_usage": True}, **self._kwargs
        )
        async for event in stream:
            if event.usage is not None:
                self._usage = (event.usage.prompt_tokens, event.usage.completion_tokens)
            if event.choices and (delta := event.choices[0].delta.content):
                yield delta

    @property
    def usage(self) -> tuple[int, int]:
        return self._usage


class OpenAIChatModel:
    def __init__(self, api_key: str, model: str):
        self._client = AsyncOpenAI(api_key=api_key)
        self.model = model

    def _payload(
        self, system: str, messages: list[dict[str, str]], max_tokens: int
    ) -> dict[str, Any]:
        return {
            "messages": [{"role": "system", "content": system}, *messages],
            "temperature": 0,
            "max_tokens": max_tokens,
        }

    async def complete(
        self, system: str, messages: list[dict[str, str]], *, max_tokens: int
    ) -> Completion:
        response = await self._client.chat.completions.create(
            model=self.model, **self._payload(system, messages, max_tokens)
        )
        usage = response.usage
        return Completion(
            text=response.choices[0].message.content or "",
            prompt_tokens=usage.prompt_tokens if usage else 0,
            completion_tokens=usage.completion_tokens if usage else 0,
        )

    def stream(
        self, system: str, messages: list[dict[str, str]], *, max_tokens: int
    ) -> _OpenAIStream:
        return _OpenAIStream(self._client, self.model, self._payload(system, messages, max_tokens))
