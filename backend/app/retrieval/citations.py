import re
from dataclasses import dataclass

from app.api.schemas import CitationOut
from app.retrieval.context import RetrievedChunk

CITATION = re.compile(r"\[(\d+)\]")
SNIPPET_CHARS = 600


@dataclass(frozen=True)
class ValidatedAnswer:
    text: str
    citations: list[CitationOut]
    low_confidence: bool


def validate(answer: str, used: list[RetrievedChunk]) -> ValidatedAnswer:
    """
    Strip any [n] the model invented, and report low confidence when nothing
    valid is left. A citation pointing at a chunk we never supplied is worse
    than no citation at all, because it looks verifiable and is not.
    """
    valid_markers = {n for n in range(1, len(used) + 1)}
    seen: list[int] = []

    def keep(match: re.Match[str]) -> str:
        n = int(match.group(1))
        if n not in valid_markers:
            return ""
        if n not in seen:
            seen.append(n)
        return match.group(0)

    cleaned = CITATION.sub(keep, answer)
    cleaned = re.sub(r" +([.,;:])", r"\1", cleaned)
    cleaned = re.sub(r"[ \t]{2,}", " ", cleaned).strip()

    citations = [
        CitationOut(
            n=n,
            document_id=used[n - 1].document_id,
            filename=used[n - 1].filename,
            page=used[n - 1].page,
            snippet=used[n - 1].text[:SNIPPET_CHARS],
            content_type=used[n - 1].content_type,  # type: ignore[arg-type]
        )
        for n in sorted(seen)
    ]

    return ValidatedAnswer(text=cleaned, citations=citations, low_confidence=not citations)
