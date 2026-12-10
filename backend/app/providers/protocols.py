from dataclasses import dataclass, field
from typing import Protocol, runtime_checkable


@dataclass(frozen=True)
class ParsedPage:
    page: int
    text: str
    # Headings found on the page, in order, detected by relative font size.
    headings: list[str] = field(default_factory=list)
    image_count: int = 0

    @property
    def is_image_only(self) -> bool:
        return self.image_count > 0 and not self.text.strip()


@dataclass(frozen=True)
class ParsedDocument:
    pages: list[ParsedPage]

    @property
    def page_count(self) -> int:
        return len(self.pages)

    @property
    def image_count(self) -> int:
        return sum(page.image_count for page in self.pages)

    @property
    def image_only_page_count(self) -> int:
        return sum(1 for page in self.pages if page.is_image_only)


@dataclass(frozen=True)
class Completion:
    text: str
    prompt_tokens: int
    completion_tokens: int


@dataclass(frozen=True)
class RerankResult:
    index: int
    score: float


@runtime_checkable
class Embedder(Protocol):
    model: str
    dim: int

    async def embed(self, texts: list[str]) -> list[list[float]]: ...


@runtime_checkable
class ChatModel(Protocol):
    model: str

    async def complete(
        self, system: str, messages: list[dict[str, str]], *, max_tokens: int
    ) -> Completion: ...

    def stream(
        self, system: str, messages: list[dict[str, str]], *, max_tokens: int
    ) -> "StreamHandle": ...


@runtime_checkable
class StreamHandle(Protocol):
    """An in-flight completion: yields text, then reports its token usage."""

    def __aiter__(self) -> "StreamHandle": ...
    async def __anext__(self) -> str: ...
    @property
    def usage(self) -> tuple[int, int]: ...


@runtime_checkable
class Reranker(Protocol):
    async def rerank(self, query: str, documents: list[str], top_n: int) -> list[RerankResult]: ...


@runtime_checkable
class Storage(Protocol):
    async def put(self, key: str, data: bytes) -> str: ...
    async def get(self, key: str) -> bytes: ...
    async def delete(self, key: str) -> None: ...


@runtime_checkable
class Parser(Protocol):
    def parse(self, data: bytes) -> ParsedDocument: ...
