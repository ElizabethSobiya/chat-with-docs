from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.db import get_session
from app.providers import registry
from app.providers.protocols import ChatModel, Embedder, Reranker, Storage

SessionDep = Annotated[AsyncSession, Depends(get_session)]
SettingsDep = Annotated[Settings, Depends(get_settings)]
EmbedderDep = Annotated[Embedder, Depends(registry.embedder)]
ChatModelDep = Annotated[ChatModel, Depends(registry.chat_model)]
SmallChatModelDep = Annotated[ChatModel, Depends(registry.small_chat_model)]
RerankerDep = Annotated[Reranker | None, Depends(registry.reranker)]
StorageDep = Annotated[Storage, Depends(registry.storage)]
