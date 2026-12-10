from dataclasses import dataclass

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.retrieval.context import RetrievedChunk

# One statement, two retrievers, fused in SQL.
#
# dense  : cosine distance over the HNSW index  (1 - distance = similarity)
# keyword: websearch_to_tsquery over the GIN index on the generated tsvector
# fusion : Reciprocal Rank Fusion, score = sum over retrievers of 1/(k + rank)
#
# RRF needs only the rank from each side, so the two score scales never have to
# be reconciled. A chunk found by both retrievers accumulates both terms and
# therefore outranks a chunk found by only one.
HYBRID_SQL = """
WITH dense AS (
    SELECT c.id,
           ROW_NUMBER() OVER (ORDER BY c.embedding <=> CAST(:query_vec AS vector)) AS rank,
           1 - (c.embedding <=> CAST(:query_vec AS vector)) AS similarity
    FROM chunks c
    WHERE c.document_id = ANY(:document_ids)
    ORDER BY c.embedding <=> CAST(:query_vec AS vector)
    LIMIT :top_k_dense
),
keyword AS (
    SELECT c.id,
           ROW_NUMBER() OVER (
               ORDER BY ts_rank_cd(c.tsv, websearch_to_tsquery('english', :query_text)) DESC
           ) AS rank
    FROM chunks c
    WHERE c.document_id = ANY(:document_ids)
      AND c.tsv @@ websearch_to_tsquery('english', :query_text)
    ORDER BY ts_rank_cd(c.tsv, websearch_to_tsquery('english', :query_text)) DESC
    LIMIT :top_k_keyword
),
fused AS (
    SELECT COALESCE(d.id, k.id) AS id,
           COALESCE(1.0 / (:rrf_k + d.rank), 0.0)
             + COALESCE(1.0 / (:rrf_k + k.rank), 0.0) AS rrf_score,
           COALESCE(d.similarity, 0.0) AS similarity
    FROM dense d
    FULL OUTER JOIN keyword k ON d.id = k.id
)
SELECT f.id, f.rrf_score, f.similarity,
       c.document_id, c.page, c.heading, c.content_type, c.text,
       doc.filename
FROM fused f
JOIN chunks c ON c.id = f.id
JOIN documents doc ON doc.id = c.document_id
ORDER BY f.rrf_score DESC, f.similarity DESC
LIMIT :limit
"""

DENSE_SQL = """
SELECT c.id,
       1 - (c.embedding <=> CAST(:query_vec AS vector)) AS similarity,
       c.document_id, c.page, c.heading, c.content_type, c.text,
       doc.filename
FROM chunks c
JOIN documents doc ON doc.id = c.document_id
WHERE c.document_id = ANY(:document_ids)
ORDER BY c.embedding <=> CAST(:query_vec AS vector)
LIMIT :limit
"""


@dataclass(frozen=True)
class SearchHit(RetrievedChunk):
    """A RetrievedChunk whose `score` is the fused score, plus the raw similarity."""

    similarity: float


def _to_vector_literal(vector: list[float]) -> str:
    return "[" + ",".join(f"{value:.7f}" for value in vector) + "]"


async def dense_search(
    session: AsyncSession, *, query_vec: list[float], document_ids: list[str], limit: int
) -> list[SearchHit]:
    rows = await session.execute(
        text(DENSE_SQL),
        {
            "query_vec": _to_vector_literal(query_vec),
            "document_ids": document_ids,
            "limit": limit,
        },
    )
    return [
        SearchHit(
            chunk_id=row.id,
            document_id=row.document_id,
            filename=row.filename,
            page=row.page,
            heading=row.heading,
            content_type=row.content_type,
            text=row.text,
            score=float(row.similarity),
            similarity=float(row.similarity),
        )
        for row in rows
    ]


async def hybrid_search(
    session: AsyncSession,
    *,
    query_vec: list[float],
    query_text: str,
    document_ids: list[str],
    top_k_dense: int,
    top_k_keyword: int,
    rrf_k: int,
    limit: int,
) -> list[SearchHit]:
    rows = await session.execute(
        text(HYBRID_SQL),
        {
            "query_vec": _to_vector_literal(query_vec),
            "query_text": query_text,
            "document_ids": document_ids,
            "top_k_dense": top_k_dense,
            "top_k_keyword": top_k_keyword,
            "rrf_k": rrf_k,
            "limit": limit,
        },
    )
    return [
        SearchHit(
            chunk_id=row.id,
            document_id=row.document_id,
            filename=row.filename,
            page=row.page,
            heading=row.heading,
            content_type=row.content_type,
            text=row.text,
            score=float(row.rrf_score),
            similarity=float(row.similarity),
        )
        for row in rows
    ]


def reciprocal_rank_fusion(ranked_lists: list[list[str]], k: int = 60) -> list[tuple[str, float]]:
    """
    Pure-Python RRF over lists of ids, best-first.

    The SQL above does this inline for the real query; this exists so the
    fusion rule itself can be unit tested without a database.
    """
    scores: dict[str, float] = {}
    for ranked in ranked_lists:
        for rank, item in enumerate(ranked, start=1):
            scores[item] = scores.get(item, 0.0) + 1.0 / (k + rank)
    return sorted(scores.items(), key=lambda pair: (-pair[1], pair[0]))
