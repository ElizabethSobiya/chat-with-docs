from itertools import pairwise

from app.ingestion.chunk import chunk_document, count_tokens
from app.providers.protocols import ParsedDocument, ParsedPage


def _doc(*pages: ParsedPage) -> ParsedDocument:
    return ParsedDocument(pages=list(pages))


def _para(word: str, n: int) -> str:
    return " ".join([word] * n)


def test_keeps_page_numbers_and_headings():
    parsed = _doc(
        ParsedPage(page=1, text="Alpha body text here.", headings=["Introduction"]),
        ParsedPage(page=7, text="Beta body text here.", headings=["Appendix"]),
    )

    chunks = chunk_document(parsed, target_tokens=50, max_tokens=80)

    by_page = {chunk.page: chunk for chunk in chunks}
    assert by_page[1].heading == "Introduction"
    assert by_page[7].heading == "Appendix"
    assert "Alpha" in by_page[1].text
    assert "Beta" in by_page[7].text


def test_loses_no_text():
    paragraphs = [_para(f"word{i}", 40) for i in range(12)]
    parsed = _doc(ParsedPage(page=1, text="\n\n".join(paragraphs)))

    chunks = chunk_document(parsed, target_tokens=100, max_tokens=150, overlap_ratio=0.0)

    joined = " ".join(chunk.text for chunk in chunks)
    for paragraph in paragraphs:
        assert paragraph in joined


def test_respects_the_max_token_limit():
    parsed = _doc(ParsedPage(page=1, text="\n\n".join(_para("token", 60) for _ in range(20))))

    chunks = chunk_document(parsed, target_tokens=200, max_tokens=300)

    assert chunks
    for chunk in chunks:
        assert count_tokens(chunk.text) <= 300


def test_splits_a_single_oversized_paragraph_without_dropping_it():
    parsed = _doc(ParsedPage(page=3, text=_para("long", 900)))

    chunks = chunk_document(parsed, target_tokens=100, max_tokens=120, overlap_ratio=0.0)

    assert len(chunks) > 1
    assert all(chunk.page == 3 for chunk in chunks)
    assert sum(chunk.text.count("long") for chunk in chunks) == 900


def test_starts_a_new_chunk_at_a_heading_boundary():
    parsed = _doc(
        ParsedPage(page=1, text="Short intro.", headings=["One"]),
        ParsedPage(page=2, text="Different section.", headings=["Two"]),
    )

    chunks = chunk_document(parsed, target_tokens=500, max_tokens=800)

    # Both would fit in one chunk by size; the heading change must still split them.
    assert len(chunks) == 2
    assert [chunk.heading for chunk in chunks] == ["One", "Two"]


def test_consecutive_chunks_share_a_paragraph_when_overlap_is_on():
    # Paragraphs must be small enough that several fit in one chunk, otherwise
    # there is nothing to carry over and overlap is impossible by definition.
    paragraphs = [f"Marker{i} " + _para("filler", 10) for i in range(12)]
    parsed = _doc(ParsedPage(page=1, text="\n\n".join(paragraphs)))

    chunks = chunk_document(parsed, target_tokens=60, max_tokens=120, overlap_ratio=0.3)

    assert len(chunks) > 1
    for current, following in pairwise(chunks):
        shared = [
            i
            for i in range(12)
            if f"Marker{i} " in current.text and f"Marker{i} " in following.text
        ]
        assert shared, f"chunk {current.ordinal} and {following.ordinal} do not overlap"


def test_overlap_can_be_turned_off():
    paragraphs = [f"Marker{i} " + _para("filler", 10) for i in range(12)]
    parsed = _doc(ParsedPage(page=1, text="\n\n".join(paragraphs)))

    chunks = chunk_document(parsed, target_tokens=60, max_tokens=120, overlap_ratio=0.0)

    seen: set[str] = set()
    for chunk in chunks:
        markers = {f"Marker{i}" for i in range(12) if f"Marker{i} " in chunk.text}
        assert not (markers & seen)
        seen |= markers


def test_skips_pages_with_no_text():
    parsed = _doc(
        ParsedPage(page=1, text="", image_count=2),
        ParsedPage(page=2, text="Real content."),
    )

    chunks = chunk_document(parsed)

    assert [chunk.page for chunk in chunks] == [2]


def test_ordinals_are_sequential():
    parsed = _doc(ParsedPage(page=1, text="\n\n".join(_para(f"x{i}", 40) for i in range(8))))

    chunks = chunk_document(parsed, target_tokens=80, max_tokens=120)

    assert [chunk.ordinal for chunk in chunks] == list(range(len(chunks)))
