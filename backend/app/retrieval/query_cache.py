import hashlib
import re
from collections import OrderedDict

_WHITESPACE = re.compile(r"\s+")


def normalise(question: str) -> str:
    """Case and whitespace are not worth a second embedding call."""
    return _WHITESPACE.sub(" ", question).strip().lower()


def key_for(question: str, model: str) -> str:
    digest = hashlib.sha256(normalise(question).encode()).hexdigest()
    return f"{model}:{digest}"


class QueryEmbeddingCache:
    """
    Small in-process LRU for query vectors.

    Repeat and near-repeat questions are common — a user rephrasing, or a reload
    — and each one is an avoidable API call. Per-process and unbounded in
    lifetime but bounded in size, which is all this needs; a shared cache would
    mean another service.
    """

    def __init__(self, maxsize: int = 256):
        self._maxsize = maxsize
        self._entries: OrderedDict[str, list[float]] = OrderedDict()
        self.hits = 0
        self.misses = 0

    def get(self, question: str, model: str) -> list[float] | None:
        key = key_for(question, model)
        if key not in self._entries:
            self.misses += 1
            return None
        self._entries.move_to_end(key)
        self.hits += 1
        return self._entries[key]

    def put(self, question: str, model: str, vector: list[float]) -> None:
        key = key_for(question, model)
        self._entries[key] = vector
        self._entries.move_to_end(key)
        while len(self._entries) > self._maxsize:
            self._entries.popitem(last=False)

    def __len__(self) -> int:
        return len(self._entries)
