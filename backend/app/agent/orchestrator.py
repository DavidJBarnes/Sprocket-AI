"""Per-run orchestration: owns Playwright lifecycle, persists steps, broadcasts events."""
from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from playwright.async_api import async_playwright
from sqlalchemy import select

from app.agent.loop import run_agent_loop
from app.config import settings
from app.db import SessionLocal
from app.events import bus
from app.models import Credential, Job, Run, RunStatus, RunStep
from app.vault import decrypt

log = logging.getLogger(__name__)


class Orchestrator:
    def __init__(self) -> None:
        self._tasks: dict[int, asyncio.Task] = {}
        self._cancel_flags: dict[int, bool] = {}

    async def enqueue(self, job_id: int) -> int:
        """Create a Run row (status=pending) and schedule the agent task. Returns run_id."""
        async with SessionLocal() as session:
            job = await session.get(Job, job_id)
            if not job:
                raise ValueError(f"Job {job_id} not found")
            run = Run(job_id=job_id, status=RunStatus.pending.value)
            session.add(run)
            await session.commit()
            await session.refresh(run)
            run_id = run.id

        task = asyncio.create_task(self._execute(run_id, job_id))
        self._tasks[run_id] = task
        task.add_done_callback(lambda _t, rid=run_id: self._tasks.pop(rid, None))
        return run_id

    def cancel(self, run_id: int) -> None:
        self._cancel_flags[run_id] = True

    async def _execute(self, run_id: int, job_id: int) -> None:
        started = datetime.now(timezone.utc)
        step_counter = {"n": 0}

        async with SessionLocal() as session:
            job = await session.get(Job, job_id)
            if not job:
                await self._finalize(run_id, RunStatus.error, error=f"Job {job_id} not found")
                return
            job_goal = job.goal
            job_start_url = job.start_url
            cred_data: dict[str, str] | None = None
            if job.credential_id:
                cred = await session.get(Credential, job.credential_id)
                if cred:
                    try:
                        cred_data = {"username": cred.username, "password": decrypt(cred.password_enc)}
                    except Exception as e:
                        await self._finalize(run_id, RunStatus.error, error=f"Credential decrypt failed: {e}")
                        return

            run = await session.get(Run, run_id)
            run.status = RunStatus.running.value
            await session.commit()

        await bus.publish(run_id, {"event": "status", "data": '{"status":"running"}'})

        async def on_step(action: str, detail: str, result: str, screenshot_path: str | None) -> None:
            step_counter["n"] += 1
            async with SessionLocal() as s:
                step = RunStep(
                    run_id=run_id,
                    step_no=step_counter["n"],
                    action=action,
                    detail=detail,
                    result=result,
                    screenshot_path=screenshot_path,
                )
                s.add(step)
                await s.commit()
                await s.refresh(step)
            await bus.publish(run_id, {
                "event": "step",
                "data": _json({
                    "step_no": step_counter["n"], "action": action, "detail": detail,
                    "result": result, "screenshot_path": screenshot_path,
                    "ts": step.ts.isoformat(),
                }),
            })

        def is_cancelled() -> bool:
            return self._cancel_flags.get(run_id, False)

        screenshots_dir = Path(settings.sprocket_storage_dir) / "screenshots" / str(run_id)

        outcome: dict[str, Any]
        try:
            async with async_playwright() as p:
                browser = await p.chromium.launch(headless=True)
                context = await browser.new_context(
                    viewport={"width": settings.agent_viewport_width, "height": settings.agent_viewport_height},
                )
                page = await context.new_page()
                try:
                    outcome = await run_agent_loop(
                        page=page,
                        goal=job_goal,
                        start_url=job_start_url,
                        credential=cred_data,
                        on_step=on_step,
                        is_cancelled=is_cancelled,
                        screenshots_dir=screenshots_dir,
                    )
                finally:
                    await context.close()
                    await browser.close()
        except Exception as e:
            log.exception("agent run %s failed", run_id)
            outcome = {"status": "error", "error": f"{type(e).__name__}: {e}"}

        duration_ms = int((datetime.now(timezone.utc) - started).total_seconds() * 1000)
        if outcome["status"] == "success":
            await self._finalize(run_id, RunStatus.success, duration_ms=duration_ms, result=outcome.get("data"))
        else:
            await self._finalize(run_id, RunStatus.error, duration_ms=duration_ms, error=outcome.get("error"))

        self._cancel_flags.pop(run_id, None)

    async def _finalize(self, run_id: int, status: RunStatus, *, duration_ms: int | None = None,
                        result: Any = None, error: str | None = None) -> None:
        async with SessionLocal() as session:
            run = await session.get(Run, run_id)
            run.status = status.value
            run.finished_at = datetime.now(timezone.utc)
            run.duration_ms = duration_ms
            run.error = error
            run.result = result if isinstance(result, dict) else ({"value": result} if result is not None else None)
            await session.commit()
        await bus.publish(run_id, {
            "event": "status",
            "data": _json({"status": status.value, "duration_ms": duration_ms, "error": error}),
        })


def _json(obj: Any) -> str:
    import json
    return json.dumps(obj, default=str)


orchestrator = Orchestrator()
