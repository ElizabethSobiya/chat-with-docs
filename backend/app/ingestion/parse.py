import pymupdf

from app.providers.protocols import ParsedDocument, ParsedPage

# A span is treated as a heading when it is this much larger than the page's
# body text. Crude, but it needs no model and works on ordinary PDFs.
HEADING_SIZE_RATIO = 1.15
MAX_HEADING_CHARS = 120


class PyMuPDFParser:
    def parse(self, data: bytes) -> ParsedDocument:
        with pymupdf.open(stream=data, filetype="pdf") as doc:
            return ParsedDocument(pages=[_parse_page(page, i + 1) for i, page in enumerate(doc)])


def _parse_page(page: pymupdf.Page, number: int) -> ParsedPage:
    blocks = page.get_text("dict")["blocks"]
    spans = [span for block in blocks for line in block.get("lines", []) for span in line["spans"]]

    body_size = _body_size(spans)
    headings = [
        text
        for span in spans
        if span["size"] >= body_size * HEADING_SIZE_RATIO
        and (text := span["text"].strip())
        and len(text) <= MAX_HEADING_CHARS
    ]

    return ParsedPage(
        page=number,
        text=page.get_text("text").strip(),
        headings=headings,
        image_count=len(page.get_images(full=True)),
    )


def _body_size(spans: list[dict[str, float]]) -> float:
    """Most common font size on the page, which is the body text."""
    if not spans:
        return 0.0
    counts: dict[float, int] = {}
    for span in spans:
        size = round(float(span["size"]), 1)
        counts[size] = counts.get(size, 0) + 1
    return max(counts.items(), key=lambda item: item[1])[0]
