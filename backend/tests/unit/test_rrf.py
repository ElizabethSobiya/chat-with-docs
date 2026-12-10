from app.retrieval.search import reciprocal_rank_fusion


def test_a_chunk_found_by_both_searches_outranks_one_found_by_either():
    dense = ["shared", "dense_only"]
    keyword = ["keyword_only", "shared"]

    ranked = reciprocal_rank_fusion([dense, keyword], k=60)

    assert ranked[0][0] == "shared"


def test_duplicates_are_merged_not_repeated():
    ranked = reciprocal_rank_fusion([["a", "b"], ["a", "c"]], k=60)

    ids = [item for item, _ in ranked]
    assert ids.count("a") == 1
    assert sorted(ids) == ["a", "b", "c"]


def test_score_is_the_sum_of_reciprocal_ranks():
    ranked = dict(reciprocal_rank_fusion([["a"], ["a"]], k=60))

    assert ranked["a"] == 2 * (1 / 61)


def test_rank_beats_list_membership():
    # "top" is first in one list only; "mid" is second in both.
    ranked = reciprocal_rank_fusion([["top", "mid"], ["other", "mid"]], k=1)

    ids = [item for item, _ in ranked]
    assert ids[0] == "mid"


def test_empty_input_is_empty_output():
    assert reciprocal_rank_fusion([]) == []
    assert reciprocal_rank_fusion([[], []]) == []
