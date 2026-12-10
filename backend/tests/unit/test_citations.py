from app.retrieval.citations import validate
from app.retrieval.context import RetrievedChunk


def _chunk(n: int) -> RetrievedChunk:
    return RetrievedChunk(
        chunk_id=f"c{n}",
        document_id=f"d{n}",
        filename=f"file{n}.pdf",
        page=n,
        heading=None,
        content_type="text",
        text=f"Body of chunk {n}. " + "x" * 1000,
        score=1.0,
    )


def test_keeps_citations_that_point_at_a_supplied_chunk():
    result = validate("The rent is monthly [1].", [_chunk(1), _chunk(2)])

    assert [c.n for c in result.citations] == [1]
    assert result.citations[0].document_id == "d1"
    assert result.low_confidence is False


def test_removes_an_out_of_range_marker():
    result = validate("Claim one [1]. Claim two [7].", [_chunk(1)])

    assert "[7]" not in result.text
    assert "[1]" in result.text
    assert [c.n for c in result.citations] == [1]


def test_sets_low_confidence_when_no_valid_citation_remains():
    result = validate("Entirely invented [9].", [_chunk(1)])

    assert result.citations == []
    assert result.low_confidence is True


def test_an_answer_with_no_citations_at_all_is_low_confidence():
    result = validate("No citation here.", [_chunk(1)])

    assert result.low_confidence is True


def test_repeated_markers_produce_one_citation_each():
    result = validate("First [1]. Second [1]. Third [2].", [_chunk(1), _chunk(2)])

    assert [c.n for c in result.citations] == [1, 2]


def test_snippet_is_capped():
    result = validate("Claim [1].", [_chunk(1)])

    assert len(result.citations[0].snippet) == 600
