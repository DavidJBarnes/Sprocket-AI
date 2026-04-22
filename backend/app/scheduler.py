"""APScheduler wrapper that mirrors the DB's jobs table.

On startup we load all enabled, scheduled jobs and register cron triggers.
On CRUD the routers call sync_job / remove_job to keep the scheduler in sync.
"""
from __future__ import annotations

import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy import select

from app.db import SessionLocal
from app.models import Job

log = logging.getLogger(__name__)


class SchedulerManager:
    def __init__(self) -> None:
        self.scheduler = AsyncIOScheduler()

    async def start(self) -> None:
        self.scheduler.start()
        async with SessionLocal() as session:
            jobs = (await session.execute(select(Job))).scalars().all()
            for job in jobs:
                self.sync_job(job)

    async def shutdown(self) -> None:
        if self.scheduler.running:
            self.scheduler.shutdown(wait=False)

    def sync_job(self, job: Job) -> None:
        job_key = str(job.id)
        self.remove_job(job.id)
        if not job.enabled or not job.schedule:
            return
        try:
            trigger = CronTrigger.from_crontab(job.schedule)
        except ValueError as e:
            log.warning("job %s: invalid cron %r (%s)", job.id, job.schedule, e)
            return

        self.scheduler.add_job(
            _fire_job, trigger=trigger, args=[job.id], id=job_key, replace_existing=True,
        )
        log.info("scheduled job %s (%s) on %r", job.id, job.name, job.schedule)

    def remove_job(self, job_id: int) -> None:
        try:
            self.scheduler.remove_job(str(job_id))
        except Exception:
            pass


async def _fire_job(job_id: int) -> None:
    from app.agent.orchestrator import orchestrator
    try:
        await orchestrator.enqueue(job_id)
    except Exception:
        log.exception("scheduler: failed to enqueue job %s", job_id)


scheduler_manager = SchedulerManager()
