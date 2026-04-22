from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import actions, credentials, jobs, runs, settings
from app.scheduler import scheduler_manager


@asynccontextmanager
async def lifespan(app: FastAPI):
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
