from app.retrieval.query_cache import QueryEmbeddingCache, normalise


def test_normalises_case_and_whitespace():
    assert normalise("  What   is\nthe Deposit? ") == "what is the deposit?"


def test_a_repeated_question_is_a_hit():
    cache = QueryEmbeddingCache()
    cache.put("What is the deposit?", "m", [0.1, 0.2])

    assert cache.get("What is the deposit?", "m") == [0.1, 0.2]
    assert cache.hits == 1


def test_case_and_spacing_differences_still_hit():
    cache = QueryEmbeddingCache()
    cache.put("What is the deposit?", "m", [0.1])

    assert cache.get("what  is the DEPOSIT?", "m") == [0.1]


def test_a_different_model_is_a_different_entry():
    cache = QueryEmbeddingCache()
    cache.put("q", "model-a", [0.1])

    # Vectors from two models are not interchangeable.
    assert cache.get("q", "model-b") is None


def test_evicts_the_least_recently_used():
    cache = QueryEmbeddingCache(maxsize=2)
    cache.put("a", "m", [1.0])
    cache.put("b", "m", [2.0])
    cache.get("a", "m")  # "a" is now the most recent
    cache.put("c", "m", [3.0])

    assert cache.get("b", "m") is None
    assert cache.get("a", "m") == [1.0]
    assert len(cache) == 2
