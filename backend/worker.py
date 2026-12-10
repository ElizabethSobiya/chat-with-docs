import asyncio

from app.ingestion.worker import run_forever

if __name__ == "__main__":
    asyncio.run(run_forever())
