import asyncio
from pathlib import Path

from app.core.errors import NotFoundError


class LocalStorage:
    """Files on a mounted volume. Blocking IO is pushed to a thread."""

    def __init__(self, root: str):
        self._root = Path(root)
        self._root.mkdir(parents=True, exist_ok=True)

    def _path(self, key: str) -> Path:
        # Keys are content hashes we generate, but never trust them with a path.
        safe = key.replace("/", "_").replace("..", "_")
        return self._root / safe

    async def put(self, key: str, data: bytes) -> str:
        await asyncio.to_thread(self._path(key).write_bytes, data)
        return key

    async def get(self, key: str) -> bytes:
        path = self._path(key)
        if not path.exists():
            raise NotFoundError(f"No stored file for {key}.")
        return await asyncio.to_thread(path.read_bytes)

    async def delete(self, key: str) -> None:
        await asyncio.to_thread(self._path(key).unlink, True)
