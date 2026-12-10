from dataclasses import dataclass

from app.ingestion.chunk import count_tokens


@dataclass(frozen=True)
class RetrievedChunk:
    chunk_id: str
    document_id: str
    filename: str
    page: int
    heading: str | None
    content_type: str
    text: str
    score: float


@dataclass(frozen=True)
class BuiltContext:
    text: str
    used: list[RetrievedChunk]
    token_count: int


def build_context(chunks: list[RetrievedChunk], token_budget: int) -> BuiltContext:
    """
    Number the chunks [1]..[n] and wrap each in a <document> tag.

    Chunks arrive best-first. We add them in that order and stop at the budget,
    so the lowest-ranked are the ones dropped.
    """
    used: list[RetrievedChunk] = []
    blocks: list[str] = []
    total = 0

    for chunk in chunks:
        block = _render(len(used) + 1, chunk)
        cost = count_tokens(block)
        if used and total + cost > token_budget:
            break
        if not used and cost > token_budget:
            # Never return an empty context: keep the single best chunk even if
            # it is oversized, otherwise a long passage silently answers nothing.
            used.append(chunk)
            blocks.append(block)
            total += cost
            break
        used.append(chunk)
        blocks.append(block)
        total += cost

    return BuiltContext(text="\n\n".join(blocks), used=used, token_count=total)


def _render(n: int, chunk: RetrievedChunk) -> str:
    heading = f"\nheading: {chunk.heading}" if chunk.heading else ""
    return (
        f'<document n="{n}" filename="{chunk.filename}" page="{chunk.page}">{heading}\n'
        f"{chunk.text}\n"
        f"</document>"
    )
