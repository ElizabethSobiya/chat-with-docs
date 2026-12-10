from app.providers.protocols import RerankResult


class CohereReranker:
    """Imported only when RERANKER=cohere, so cohere stays an optional dependency."""

    def __init__(self, api_key: str, model: str = "rerank-v3.5"):
        import cohere

        self._client = cohere.AsyncClientV2(api_key=api_key)
        self._model = model

    async def rerank(self, query: str, documents: list[str], top_n: int) -> list[RerankResult]:
        response = await self._client.rerank(
            model=self._model, query=query, documents=documents, top_n=top_n
        )
        return [RerankResult(index=r.index, score=r.relevance_score) for r in response.results]
