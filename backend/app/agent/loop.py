"""Claude tool-use loop driving a Playwright browser session.

Keeps the LLM context small by summarizing page state after each tool call
rather than dumping the full DOM.
"""
from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

from anthropic import AsyncAnthropic
from playwright.async_api import Page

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
        title = await page.title()
        # Compact text snapshot of interactive elements
        text = await page.evaluate(
            """() => {
                const seen = new Set();
                const pick = (el) => {
                    const role = el.getAttribute('role') || el.tagName.toLowerCase();
                    const label =
                        el.getAttribute('aria-label') ||
                        (el.labels && el.labels[0] && el.labels[0].innerText) ||
                        el.innerText || el.value || el.placeholder || '';
                    const trimmed = (label || '').trim().slice(0, 80);
                    if (!trimmed) return null;
                    const key = role + '|' + trimmed;
                    if (seen.has(key)) return null;
                    seen.add(key);
                    return `${role}: ${trimmed}`;
                };
                const nodes = document.querySelectorAll(
                    'a,button,input,textarea,select,[role=button],[role=link],[role=textbox]'
                );
                const out = [];
                for (const n of nodes) {
                    const rect = n.getBoundingClientRect();
                    if (rect.width === 0 || rect.height === 0) continue;
                    const d = pick(n);
                    if (d) out.push(d);
                    if (out.length >= 50) break;
                }
                return out.join('\\n');
            }"""
        )
        body_preview = await page.evaluate("() => (document.body.innerText || '').slice(0, 1500)")
        return (
            f"URL: {url}\nTitle: {title}\n\nInteractive elements:\n{text}\n\n"
            f"Body preview:\n{body_preview}"
        )
    except Exception as e:
        return f"(could not read page: {e})"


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
    """Execute the agent loop. Calls `on_step(action, detail, result, screenshot_path|None)`
    for each completed step. Returns {'status': 'success'|'error', 'data': ..., 'error': ...}."""

    if not settings.anthropic_api_key:
        raise RuntimeError("ANTHROPIC_API_KEY is not set")

    client = AsyncAnthropic(api_key=settings.anthropic_api_key)
    executor = ToolExecutor(page, credential)

    # Seed with initial navigation and snapshot
    await page.goto(start_url, wait_until="domcontentloaded", timeout=30_000)
    await on_step("navigate", start_url, "Loaded start URL", await _screenshot(page, screenshots_dir, 0))

    messages: list[dict[str, Any]] = [
        {
            "role": "user",
            "content": (
                f"Goal: {goal}\n"
                f"Start URL: {start_url}\n"
                f"Credential attached: {'yes' if credential else 'no'}\n\n"
                f"Initial page state:\n{await _page_snapshot(page)}"
            ),
        }
    ]

    step_no = 1
    for _ in range(settings.agent_max_steps):
        if is_cancelled():
            return {"status": "error", "error": "Cancelled"}

        resp = await client.messages.create(
            model=settings.sprocket_agent_model,
            max_tokens=2048,
            system=SYSTEM_PROMPT,
            tools=TOOL_DEFINITIONS,
            messages=messages,
        )

        tool_uses = [b for b in resp.content if b.type == "tool_use"]
        text_blocks = [b for b in resp.content if b.type == "text"]

        messages.append({"role": "assistant", "content": [b.model_dump() for b in resp.content]})

        if resp.stop_reason != "tool_use" or not tool_uses:
            reason = text_blocks[0].text if text_blocks else "no tool call issued"
            return {"status": "error", "error": f"Agent stopped without calling a tool: {reason}"}

        tool_results_block: list[dict[str, Any]] = []

        for tu in tool_uses:
            try:
                detail, result, action = await executor.run(tu.name, tu.input or {})
                screenshot_path = None
                if action in ("navigate", "click", "type", "done", "screenshot"):
                    screenshot_path = await _screenshot(page, screenshots_dir, step_no)

                await on_step(action, detail, result, screenshot_path)

                if executor.done:
                    return {"status": "success", "data": executor.done_data, "summary": executor.done_summary}
                if executor.failed:
                    return {"status": "error", "error": executor.fail_reason}

                snapshot = await _page_snapshot(page)
                tool_results_block.append({
                    "type": "tool_result",
                    "tool_use_id": tu.id,
                    "content": f"{result}\n\n{snapshot}",
                })
            except Exception as e:
                err = f"{type(e).__name__}: {e}"
                await on_step("error", f"{tu.name}({json.dumps(tu.input or {})[:200]})", err, None)
                tool_results_block.append({
                    "type": "tool_result",
                    "tool_use_id": tu.id,
                    "content": f"Error: {err}",
                    "is_error": True,
                })

            step_no += 1

        messages.append({"role": "user", "content": tool_results_block})

    return {"status": "error", "error": f"Max steps ({settings.agent_max_steps}) reached"}


async def _screenshot(page: Page, directory: Path, step_no: int) -> str | None:
    try:
        directory.mkdir(parents=True, exist_ok=True)
        path = directory / f"{step_no:03d}.png"
        await page.screenshot(path=str(path), full_page=False)
        return str(path)
    except Exception as e:
        log.warning("screenshot failed: %s", e)
        return None
