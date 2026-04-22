from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.models import Job

router = APIRouter(tags=["actions"])


@router.post("/jobs/{job_id}/run", status_code=202)
async def run_job_now(job_id: int, session: AsyncSession = Depends(get_session)):
    job = await session.get(Job, job_id)
    if not job:
        raise HTTPException(404, "Job not found")

    from app.agent.orchestrator import orchestrator
    run_id = await orchestrator.enqueue(job_id)
    return {"run_id": run_id}
