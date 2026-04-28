import logging
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI

logging.getLogger("app").setLevel(logging.INFO)
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import update

from app.db import SessionLocal
from app.models import Run, RunStatus
from app.routers import actions, credentials, jobs, runs, settings
from app.scheduler import scheduler_manager


async def _cleanup_orphaned_runs() -> None:
    """Mark any runs left in 'running'/'pending' state as error — they were interrupted by a restart."""
    async with SessionLocal() as session:
        await session.execute(
            update(Run)
            .where(Run.status.in_([RunStatus.running.value, RunStatus.pending.value]))
            .values(
                status=RunStatus.error.value,
                finished_at=datetime.now(timezone.utc),
                error="Interrupted: server restarted while run was in progress",
            )
        )
        await session.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await _cleanup_orphaned_runs()
    await scheduler_manager.start()
    try:
        yield
    finally:
        await scheduler_manager.shutdown()


app = FastAPI(title="Sprocket", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(jobs.router)
app.include_router(credentials.router)
app.include_router(runs.router)
app.include_router(settings.router)
app.include_router(actions.router)


@app.get("/health")
async def health():
    return {"ok": True}
