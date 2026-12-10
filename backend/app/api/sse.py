import json
from collections.abc import AsyncIterator

from app.core.errors import AppError, error_body
from app.core.logging import get_logger

log = get_logger(__name__)


def frame(event: str, data: object) -> str:
    return f"event: {event}\ndata: {json.dumps(data, separators=(',', ':'))}\n\n"


async def event_stream(source: AsyncIterator[dict[str, object]]) -> AsyncIterator[str]:
    """
    Serialise service events as SSE.

    Once the response has started we cannot change the status code, so a failure
    mid-stream is delivered as an `error` event carrying the usual error body.
    """
    try:
        async for item in source:
            yield frame(str(item["event"]), item["data"])
    except AppError as exc:
        yield frame("error", error_body(exc.code, exc.message))
    except Exception as exc:
        log.exception("stream_failed", error=str(exc))
        yield frame("error", error_body("internal_error", "The answer could not be generated."))
