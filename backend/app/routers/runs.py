import asyncio
import json
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from sse_starlette.sse import EventSourceResponse

from app import schemas
from app.config import settings
from app.db import get_session
from app.events import bus
from app.models import Job, Run, RunStatus, RunStep

router = APIRouter(prefix="/runs", tags=["runs"])


@router.get("", response_model=list[schemas.RunSummary])
async def list_runs(limit: int = 50, job_id: int | None = None, session: AsyncSession = Depends(get_session)):
    step_count = func.count(RunStep.id).label("step_count")
    stmt = (
        select(Run, Job.name, step_count)
        .join(Job, Job.id == Run.job_id)
        .outerjoin(RunStep, RunStep.run_id == Run.id)
        .group_by(Run.id, Job.name)
        .order_by(desc(Run.started_at))
        .limit(limit)
    )
    if job_id is not None:
        stmt = stmt.where(Run.job_id == job_id)
    rows = (await session.execute(stmt)).all()
    return [
        schemas.RunSummary(
            id=r.id,
            job_id=r.job_id,
            job_name=name,
            status=r.status,
            started_at=r.started_at,
            duration_ms=r.duration_ms,
            step_count=sc or 0,
            cost_usd=r.cost_usd,
        )
        for r, name, sc in rows
    ]


@router.get("/{run_id}", response_model=schemas.RunOut)
async def get_run(run_id: int, session: AsyncSession = Depends(get_session)):
    run = (
        await session.execute(
            select(Run).options(selectinload(Run.steps), selectinload(Run.job)).where(Run.id == run_id)
        )
    ).scalar_one_or_none()
    if not run:
        raise HTTPException(404, "Run not found")
    out = schemas.RunOut.model_validate(run)
    out.job_name = run.job.name
    return out


@router.post("/{run_id}/cancel", status_code=204)
async def cancel_run(run_id: int, session: AsyncSession = Depends(get_session)):
    # Cancellation semantics are best-effort: the agent loop checks a flag between steps.
    from app.agent.orchestrator import orchestrator
    orchestrator.cancel(run_id)


@router.get("/{run_id}/events")
async def run_events(run_id: int, session: AsyncSession = Depends(get_session)):
    run = await session.get(Run, run_id)
    if not run:
        raise HTTPException(404, "Run not found")

    q = bus.subscribe(run_id)

    async def gen():
        try:
            # Replay existing steps first
            existing = (await session.execute(
                select(RunStep).where(RunStep.run_id == run_id).order_by(RunStep.step_no)
            )).scalars().all()
            for s in existing:
                yield {
                    "event": "step",
                    "data": json.dumps({
                        "step_no": s.step_no, "action": s.action, "detail": s.detail,
                        "result": s.result, "screenshot_path": s.screenshot_path,
                        "ts": s.ts.isoformat(),
                    }),
                }
            # If run already finished, emit status and close
            fresh = await session.get(Run, run_id)
            if fresh and fresh.status in (RunStatus.success.value, RunStatus.error.value):
                yield {"event": "status", "data": json.dumps({"status": fresh.status, "duration_ms": fresh.duration_ms, "error": fresh.error})}
                return
            # Stream live events
            while True:
                event = await asyncio.wait_for(q.get(), timeout=60)
                yield event
                if event.get("event") == "status":
                    return
        except asyncio.TimeoutError:
            yield {"event": "ping", "data": "{}"}
        finally:
            bus.unsubscribe(run_id, q)

    return EventSourceResponse(gen())


@router.get("/{run_id}/screenshots/{step_no}")
async def get_screenshot(run_id: int, step_no: int, session: AsyncSession = Depends(get_session)):
    step = (await session.execute(
        select(RunStep).where(RunStep.run_id == run_id, RunStep.step_no == step_no)
    )).scalar_one_or_none()
    if not step or not step.screenshot_path:
        raise HTTPException(404, "Screenshot not found")
    p = Path(step.screenshot_path)
    if not p.is_absolute():
        p = Path(settings.sprocket_storage_dir) / p
    if not p.exists():
        raise HTTPException(404, "Screenshot file missing")
    return FileResponse(str(p), media_type="image/png")
