from fastapi import APIRouter
from fastapi.responses import StreamingResponse

from app.api.schemas import ChatRequest
from app.api.sse import event_stream
from app.core.deps import (
    ChatModelDep,
    EmbedderDep,
    RerankerDep,
    SessionDep,
    SettingsDep,
    SmallChatModelDep,
)
from app.retrieval.service import ChatService

router = APIRouter(tags=["chat"])


@router.post("/chat")
async def chat(
    request: ChatRequest,
    session: SessionDep,
    settings: SettingsDep,
    embedder: EmbedderDep,
    chat_model: ChatModelDep,
    small_model: SmallChatModelDep,
    reranker: RerankerDep,
) -> StreamingResponse:
    service = ChatService(
        session,
        settings=settings,
        embedder=embedder,
        chat_model=chat_model,
        small_model=small_model,
        reranker=reranker,
    )
    # Validate before streaming so a bad request is still a real status code.
    await service.validate_request(request)

    return StreamingResponse(
        event_stream(service.answer(request)),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
