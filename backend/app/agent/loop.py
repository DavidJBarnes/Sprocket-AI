"""Claude tool-use loop driving a Playwright browser session."""
from __future__ import annotations

import asyncio
import json
import logging
import time
from pathlib import Path
from typing import Any

from anthropic import AsyncAnthropic
from playwright.async_api import Error as PWError, Page

from app.agent.tools import TOOL_DEFINITIONS, ToolExecutor
from app.config import settings

log = logging.getLogger(__name__)


SYSTEM_PROMPT = """You are Sprocket, a web-browsing agent. Your job is to accomplish a goal \
by driving a real browser via the provided tools.

Principles:
- One tool call per step. Wait for the result before deciding the next action.
- Prefer role+name targeting (e.g. role='button', name='Sign In') over CSS selectors.
- If the job has a credential attached, use {{credential.username}} and {{credential.password}} \
as the `value` in the `type` tool. These placeholders are substituted securely; you must never \
attempt to read, echo, or infer the actual password.
- When the goal is achieved, call `done` with a brief summary and (if the goal involved data \
extraction) the structured data under `data`.
- If the goal cannot be achieved (e.g. you hit a login wall with no credential), call `fail` \
with the reason. Do not loop forever.
- Be efficient. Don't re-screenshot or re-extract without a reason.
"""


async def _page_snapshot(page: Page) -> str:
    try:
        url = page.url
        t0 = time.monotonic()

        # Wait for the page to be at least networkidle or committed so
        # body.textContent is stable and doesn't block on ongoing fetches.
        try:
            await asyncio.wait_for(
                page.wait_for_load_state("domcontentloaded"),
                timeout=8,
            )
        except Exception:
            pass  # best-effort; proceed with current state

        title = await asyncio.wait_for(page.title(), timeout=5)

        # Use textContent (no reflow) instead of innerText (forces layout recalc).
        # Grab from <main> / <body> — whichever gives content first.
        body_preview = await asyncio.wait_for(
            page.evaluate("""() => {
                const root = document.querySelector('main') || document.body;
                return (root.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 2000);
            }"""),
            timeout=8,
        )

        # Interactive elements — textContent on labels is safe from reflow too.
        elements = await asyncio.wait_for(
            page.evaluate("""() => {
                const seen = new Set();
                const nodes = document.querySelectorAll(
                    'a,button,input,textarea,select,[role=button],[role=link],[role=textbox]'
                );
                const out = [];
                for (const n of nodes) {
                    const rect = n.getBoundingClientRect();
                    if (rect.width === 0 || rect.height === 0) continue;
                    const role = n.getAttribute('role') || n.tagName.toLowerCase();
                    const label = (
                        n.getAttribute('aria-label') ||
                        n.getAttribute('placeholder') ||
                        n.getAttribute('value') ||
                        n.textContent || ''
                    ).trim().slice(0, 80);
                    if (!label) continue;
                    const key = role + '|' + label;
                    if (seen.has(key)) continue;
                    seen.add(key);
                    out.push(`${role}: ${label}`);
                    if (out.length >= 40) break;
                }
                return out.join('\\n');
            }"""),
            timeout=8,
        )

        elapsed = time.monotonic() - t0
        log.info("snapshot OK url=%s title=%r elapsed=%.2fs", url, title[:60], elapsed)
        return (
            f"URL: {url}\nTitle: {title}\n\n"
            f"Interactive elements:\n{elements}\n\n"
            f"Body preview:\n{body_preview}"
        )
    except Exception as e:
        log.warning("snapshot failed url=%s error=%s", page.url, e)
        return f"URL: {page.url}\n(snapshot failed: {e})"


async def run_agent_loop(
    *,
    page: Page,
    goal: str,
    start_url: str,
    credential: dict[str, str] | None,
    on_step,
    is_cancelled,
    screenshots_dir: Path,
) -> dict[str, Any]:
    """Drive the browser with Claude tool-use until the goal is done or max_steps reached."""

    if not settings.anthropic_api_key:
        raise RuntimeError("ANTHROPIC_API_KEY is not set")

    client = AsyncAnthropic(api_key=settings.anthropic_api_key, timeout=90.0)
    executor = ToolExecutor(page, credential)

    total_input_tokens = 0
    total_output_tokens = 0

    def _tok() -> dict[str, int]:
        return {"input_tokens": total_input_tokens, "output_tokens": total_output_tokens}

    # ── Seed: navigate to start URL ──────────────────────────────────────────
    log.info("run starting goal=%r start_url=%s", goal[:60], start_url)
    await page.goto(start_url, wait_until="domcontentloaded", timeout=30_000)
    await on_step("navigate", start_url, "Loaded start URL", await _screenshot(page, screenshots_dir, 0))

    initial_snapshot = await _page_snapshot(page)
    messages: list[dict[str, Any]] = [
        {
            "role": "user",
            "content": (
                f"Goal: {goal}\n"
                f"Start URL: {start_url}\n"
                f"Credential attached: {'yes' if credential else 'no'}\n\n"
                f"Initial page state:\n{initial_snapshot}"
            ),
        }
    ]

    step_no = 1
    for iteration in range(settings.agent_max_steps):
        if is_cancelled():
            return {"status": "error", "error": "Cancelled", **_tok()}

        # ── Call Claude ───────────────────────────────────────────────────────
        log.info("calling Claude iteration=%d step_no=%d msgs=%d", iteration, step_no, len(messages))
        t0 = time.monotonic()
        resp = await client.messages.create(
            model=settings.sprocket_agent_model,
            max_tokens=2048,
            system=SYSTEM_PROMPT,
            tools=TOOL_DEFINITIONS,
            messages=messages,
        )
        log.info("Claude responded in %.2fs stop_reason=%s", time.monotonic() - t0, resp.stop_reason)

        if resp.usage:
            total_input_tokens += resp.usage.input_tokens or 0
            total_output_tokens += resp.usage.output_tokens or 0

        tool_uses = [b for b in resp.content if b.type == "tool_use"]
        text_blocks = [b for b in resp.content if b.type == "text"]

        messages.append({"role": "assistant", "content": [b.model_dump() for b in resp.content]})

        if resp.stop_reason != "tool_use" or not tool_uses:
            reason = text_blocks[0].text if text_blocks else "no tool call issued"
            log.warning("agent stopped: %s", reason[:200])
            return {"status": "error", "error": f"Agent stopped without calling a tool: {reason}", **_tok()}

        tool_results_block: list[dict[str, Any]] = []

        for tu in tool_uses:
            log.info("executing tool=%s input=%s", tu.name, json.dumps(tu.input or {})[:120])
            try:
                detail, result, action = await executor.run(tu.name, tu.input or {})
                screenshot_path = None
                if action in ("navigate", "click", "type", "done", "screenshot"):
                    screenshot_path = await _screenshot(page, screenshots_dir, step_no)

                await on_step(action, detail, result, screenshot_path)
                log.info("tool done action=%s result=%r", action, result[:80])

                if executor.done:
                    return {"status": "success", "data": executor.done_data, "summary": executor.done_summary, **_tok()}
                if executor.failed:
                    return {"status": "error", "error": executor.fail_reason, **_tok()}

                log.info("taking page snapshot after tool=%s", action)
                snapshot = await _page_snapshot(page)
                tool_results_block.append({
                    "type": "tool_result",
                    "tool_use_id": tu.id,
                    "content": f"{result}\n\n{snapshot}",
                })
            except Exception as e:
                err = f"{type(e).__name__}: {e}"
                log.warning("tool %s raised: %s", tu.name, err)
                # Page crash is unrecoverable — bail out immediately
                if "crashed" in err.lower() or "target closed" in err.lower():
                    await on_step("error", f"{tu.name} — page crashed", err, None)
                    return {"status": "error", "error": f"Browser page crashed: {err}", **_tok()}
                await on_step("error", f"{tu.name}({json.dumps(tu.input or {})[:200]})", err, None)
                tool_results_block.append({
                    "type": "tool_result",
                    "tool_use_id": tu.id,
                    "content": f"Error: {err}",
                    "is_error": True,
                })

            step_no += 1

        messages.append({"role": "user", "content": tool_results_block})

    return {"status": "error", "error": f"Max steps ({settings.agent_max_steps}) reached", **_tok()}


async def _screenshot(page: Page, directory: Path, step_no: int) -> str | None:
    try:
        directory.mkdir(parents=True, exist_ok=True)
        path = directory / f"{step_no:03d}.png"
        await page.screenshot(path=str(path), full_page=False)
        return str(path)
    except Exception as e:
        log.warning("screenshot failed: %s", e)
        return None
