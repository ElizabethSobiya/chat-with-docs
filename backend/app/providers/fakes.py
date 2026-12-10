import hashlib
import math
import re

from app.providers.protocols import Completion, RerankResult

_WORD = re.compile(r"[a-z0-9]+")


def _tokens(text: str) -> list[str]:
    return _WORD.findall(text.lower())


class FakeEmbedder:
    """
    Deterministic bag-of-words hashed into `dim` dimensions and L2-normalised.

    Shared vocabulary lands in shared dimensions, so two texts that use the same
    words really do score a high cosine similarity. That is what lets retrieval
    tests be meaningful without touching the network.
    """

    def __init__(self, dim: int = 1536, model: str = "fake-embedding"):
        self.dim = dim
        self.model = model
        self.calls = 0

    async def embed(self, texts: list[str]) -> list[list[float]]:
        self.calls += 1
        return [self._vector(text) for text in texts]

    def _vector(self, text: str) -> list[float]:
        vector = [0.0] * self.dim
        for token in _tokens(text):
            digest = hashlib.sha256(token.encode()).digest()
            index = int.from_bytes(digest[:4], "big") % self.dim
            sign = 1.0 if digest[4] % 2 == 0 else -1.0
            vector[index] += sign
        norm = math.sqrt(sum(value * value for value in vector))
        if norm == 0:
            # An empty or stopword-only string still needs a unit vector.
            vector[0] = 1.0
            return vector
        return [value / norm for value in vector]


class _FakeStream:
    def __init__(self, chunks: list[str], usage: tuple[int, int]):
        self._chunks = chunks
        self._index = 0
        self._usage = usage

    def __aiter__(self) -> "_FakeStream":
        return self

    async def __anext__(self) -> str:
        if self._index >= len(self._chunks):
            raise StopAsyncIteration
        chunk = self._chunks[self._index]
        self._index += 1
        return chunk

    @property
    def usage(self) -> tuple[int, int]:
        return self._usage


class FakeChatModel:
    """
    Records every call so tests can assert the LLM was skipped.

    The reply always cites [1] so the happy path produces a valid citation;
    tests assert on decisions, never on this wording.
    """

    def __init__(self, reply: str = "The answer is in the provided context [1]."):
        self.model = "fake-chat"
        self.calls = 0
        self.last_messages: list[dict[str, str]] = []
        self.reply = reply

    def _record(self, messages: list[dict[str, str]]) -> None:
        self.calls += 1
        self.last_messages = messages

    async def complete(
        self, system: str, messages: list[dict[str, str]], *, max_tokens: int
    ) -> Completion:
        self._record(messages)
        return Completion(text=self.reply, prompt_tokens=10, completion_tokens=5)

    def stream(
        self, system: str, messages: list[dict[str, str]], *, max_tokens: int
    ) -> _FakeStream:
        self._record(messages)
        words = self.reply.split(" ")
        chunks = [word if i == 0 else f" {word}" for i, word in enumerate(words)]
        return _FakeStream(chunks, (10, 5))


class FakeReranker:
    """Scores by word overlap with the query, so ordering is predictable."""

    def __init__(self) -> None:
        self.calls = 0

    async def rerank(self, query: str, documents: list[str], top_n: int) -> list[RerankResult]:
        self.calls += 1
        wanted = set(_tokens(query))
        scored = [
            RerankResult(index=i, score=_overlap(wanted, set(_tokens(doc))))
            for i, doc in enumerate(documents)
        ]
        scored.sort(key=lambda result: result.score, reverse=True)
        return scored[:top_n]


def _overlap(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)
