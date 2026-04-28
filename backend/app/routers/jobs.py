from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app import schemas
from app.db import get_session
from app.models import Job, Run, RunStatus, RunStep
from app.schemas import compute_run_cost

router = APIRouter(prefix="/jobs", tags=["jobs"])


async def _serialize(session: AsyncSession, job: Job) -> schemas.JobOut:
    total = (await session.execute(select(func.count()).select_from(Run).where(Run.job_id == job.id))).scalar_one()
    successes = (await session.execute(
        select(func.count()).select_from(Run).where(Run.job_id == job.id, Run.status == RunStatus.success.value)
    )).scalar_one()
    last = (await session.execute(
        select(Run).where(Run.job_id == job.id).order_by(desc(Run.started_at)).limit(1)
    )).scalar_one_or_none()
    step_count = 0
    if last:
        step_count = (await session.execute(
            select(func.count()).select_from(RunStep).where(RunStep.run_id == last.id)
        )).scalar_one()

    total_cost = (await session.execute(
        select(func.sum(Run.cost_usd)).where(Run.job_id == job.id)
    )).scalar_one()

    out = schemas.JobOut.model_validate(job)
    out.total_runs = total
    out.success_rate = int(round(100 * successes / total)) if total else 0
    out.total_cost_usd = float(total_cost) if total_cost is not None else None
    if last:
        out.last_run = schemas.LastRunSummary(
            id=last.id, status=last.status, at=last.started_at, steps=step_count
        )
    return out


@router.get("", response_model=list[schemas.JobOut])
async def list_jobs(session: AsyncSession = Depends(get_session)):
    jobs = (await session.execute(select(Job).order_by(Job.id))).scalars().all()
    return [await _serialize(session, j) for j in jobs]


@router.get("/{job_id}", response_model=schemas.JobOut)
async def get_job(job_id: int, session: AsyncSession = Depends(get_session)):
    job = await session.get(Job, job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    return await _serialize(session, job)


@router.post("", response_model=schemas.JobOut, status_code=201)
async def create_job(payload: schemas.JobCreate, session: AsyncSession = Depends(get_session)):
    job = Job(**payload.model_dump())
    session.add(job)
    await session.commit()
    await session.refresh(job)

    # Register with scheduler if enabled and scheduled
    from app.scheduler import scheduler_manager
    scheduler_manager.sync_job(job)

    return await _serialize(session, job)


@router.patch("/{job_id}", response_model=schemas.JobOut)
async def update_job(job_id: int, payload: schemas.JobUpdate, session: AsyncSession = Depends(get_session)):
    job = await session.get(Job, job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(job, k, v)
    await session.commit()
    await session.refresh(job)

    from app.scheduler import scheduler_manager
    scheduler_manager.sync_job(job)

    return await _serialize(session, job)


@router.delete("/{job_id}", status_code=204)
async def delete_job(job_id: int, session: AsyncSession = Depends(get_session)):
    job = await session.get(Job, job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    await session.delete(job)
    await session.commit()

    from app.scheduler import scheduler_manager
    scheduler_manager.remove_job(job_id)
