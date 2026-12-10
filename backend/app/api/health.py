from fastapi import APIRouter, Response
from sqlalchemy import text

from app.core.deps import SessionDep

router = APIRouter()


@router.get("/health")
async def health(response: Response, session: SessionDep) -> dict[str, str]:
    try:
        await session.execute(text("SELECT 1"))
    except Exception:
        response.status_code = 503
        return {"status": "degraded", "database": "unavailable"}
    return {"status": "ok", "database": "ok"}
