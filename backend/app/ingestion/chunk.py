import re
from collections.abc import Iterator
from dataclasses import dataclass

import tiktoken

from app.providers.protocols import ParsedDocument

_ENCODING = tiktoken.get_encoding("cl100k_base")

PARAGRAPH_BREAK = re.compile(r"\n\s*\n")


def count_tokens(text: str) -> int:
    return len(_ENCODING.encode(text))


@dataclass(frozen=True)
class TextChunk:
    ordinal: int
    page: int
    heading: str | None
    text: str
    token_count: int


@dataclass(frozen=True)
class _Unit:
    """A paragraph, tagged with the page and heading it belongs to."""

    page: int
    heading: str | None
    text: str
    tokens: int


def chunk_document(
    parsed: ParsedDocument,
    *,
    target_tokens: int = 500,
    max_tokens: int = 800,
    overlap_ratio: float = 0.15,
) -> list[TextChunk]:
    """
    Split on heading and paragraph boundaries, packing paragraphs up to
    `target_tokens` and never exceeding `max_tokens`. Each chunk keeps the page
    and heading it came from, and consecutive chunks overlap by `overlap_ratio`
    so a fact split across a boundary is still retrievable.
    """
    units = list(_units(parsed, max_tokens))
    chunks: list[TextChunk] = []
    pending: list[_Unit] = []

    def flush() -> None:
        if not pending:
            return
        chunks.append(
            TextChunk(
                ordinal=len(chunks),
                page=pending[0].page,
                heading=pending[0].heading,
                text="\n\n".join(unit.text for unit in pending),
                token_count=sum(unit.tokens for unit in pending),
            )
        )

    for unit in units:
        starts_section = pending and unit.heading != pending[-1].heading
        would_overflow = sum(u.tokens for u in pending) + unit.tokens > target_tokens

        if pending and (starts_section or would_overflow):
            flush()
            pending = _carry_over(pending, overlap_ratio) if not starts_section else []

        pending.append(unit)

        if sum(u.tokens for u in pending) >= max_tokens:
            flush()
            pending = _carry_over(pending, overlap_ratio)

    flush()
    return chunks


def _carry_over(pending: list[_Unit], overlap_ratio: float) -> list[_Unit]:
    """Keep trailing paragraphs worth roughly `overlap_ratio` of the chunk."""
    if overlap_ratio <= 0:
        return []
    budget = sum(unit.tokens for unit in pending) * overlap_ratio
    carried: list[_Unit] = []
    total = 0.0
    for unit in reversed(pending):
        if total + unit.tokens > budget and carried:
            break
        carried.insert(0, unit)
        total += unit.tokens
    # Never carry the whole chunk, or packing would not advance.
    return carried if len(carried) < len(pending) else carried[1:]


def _units(parsed: ParsedDocument, max_tokens: int) -> Iterator[_Unit]:
    for page in parsed.pages:
        if not page.text.strip():
            continue
        heading = page.headings[0] if page.headings else None
        for paragraph in PARAGRAPH_BREAK.split(page.text):
            text = paragraph.strip()
            if not text:
                continue
            tokens = count_tokens(text)
            if tokens <= max_tokens:
                yield _Unit(page.page, heading, text, tokens)
            else:
                yield from _split_oversized(text, page.page, heading, max_tokens)


def _split_oversized(text: str, page: int, heading: str | None, max_tokens: int) -> Iterator[_Unit]:
    """A single paragraph above the cap is split on token count, losing nothing."""
    ids = _ENCODING.encode(text)
    for start in range(0, len(ids), max_tokens):
        window = ids[start : start + max_tokens]
        yield _Unit(page, heading, _ENCODING.decode(window), len(window))
