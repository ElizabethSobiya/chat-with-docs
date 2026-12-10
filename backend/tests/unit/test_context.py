from app.ingestion.chunk import count_tokens
from app.retrieval.context import RetrievedChunk, build_context


def _chunk(n: int, words: int = 50, score: float = 1.0) -> RetrievedChunk:
    return RetrievedChunk(
        chunk_id=f"c{n}",
        document_id="d1",
        filename="file.pdf",
        page=n,
        heading=None,
        content_type="text",
        text=" ".join([f"word{n}"] * words),
        score=score,
    )


def test_stays_within_the_token_budget():
    chunks = [_chunk(n) for n in range(20)]

    built = build_context(chunks, token_budget=400)

    assert count_tokens(built.text) <= 400
    assert len(built.used) < len(chunks)


def test_drops_the_lowest_ranked_first():
    chunks = [_chunk(n, score=1.0 - n / 10) for n in range(10)]

    built = build_context(chunks, token_budget=400)

    kept = [chunk.chunk_id for chunk in built.used]
    # Chunks arrive best-first, so whatever is kept is a prefix of the input.
    assert kept == [chunk.chunk_id for chunk in chunks[: len(kept)]]


def test_numbers_the_chunks_from_one():
    built = build_context([_chunk(1, words=5), _chunk(2, words=5)], token_budget=1000)

    assert 'n="1"' in built.text
    assert 'n="2"' in built.text


def test_wraps_each_chunk_and_names_its_source():
    built = build_context([_chunk(3, words=5)], token_budget=1000)

    assert "<document" in built.text and "</document>" in built.text
    assert 'filename="file.pdf"' in built.text
    assert 'page="3"' in built.text


def test_keeps_the_best_chunk_even_when_it_alone_exceeds_the_budget():
    built = build_context([_chunk(1, words=500)], token_budget=50)

    # An empty context would silently answer nothing, which is worse.
    assert len(built.used) == 1


def test_no_chunks_produces_an_empty_context():
    built = build_context([], token_budget=1000)

    assert built.used == []
    assert built.text == ""
