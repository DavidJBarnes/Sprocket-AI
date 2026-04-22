"""Playwright-backed tools exposed to the Claude agent.

Design notes:
- Tools accept human-readable inputs (role/text/selector), not pixel coordinates.
- `type` performs credential placeholder substitution at the last possible moment
  so secrets never appear in LLM-visible inputs or step detail logs.
"""
from __future__ import annotations

import asyncio
import re
from typing import Any

from playwright.async_api import Locator, Page, TimeoutError as PWTimeout

CREDENTIAL_PATTERN = re.compile(r"\{\{\s*credential\.(username|password)\s*\}\}")


TOOL_DEFINITIONS: list[dict[str, Any]] = [
    {
        "name": "navigate",
        "description": "Navigate the browser to a URL. Waits for the page to reach DOMContentLoaded.",
        "input_schema": {
            "type": "object",
            "properties": {"url": {"type": "string", "description": "Absolute URL including scheme."}},
            "required": ["url"],
        },
    },
    {
        "name": "click",
        "description": (
            "Click an element. Prefer role+name targeting via 'role' + 'name'. "
            "Fall back to 'text' (visible text) or 'selector' (CSS) when role is ambiguous."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "role": {"type": "string", "description": "ARIA role, e.g. 'button', 'link', 'textbox'."},
                "name": {"type": "string", "description": "Accessible name (visible label) of the element."},
                "text": {"type": "string", "description": "Visible text of the element."},
                "selector": {"type": "string", "description": "CSS selector (last resort)."},
            },
        },
    },
    {
        "name": "type",
        "description": (
            "Type a value into an input. Targeting follows the same rules as 'click'. "
            "The value may contain credential placeholders: {{credential.username}} and {{credential.password}}. "
            "These are substituted securely at execution time and never logged."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "role": {"type": "string"},
                "name": {"type": "string"},
                "label": {"type": "string", "description": "Label text for the input (preferred for forms)."},
                "selector": {"type": "string"},
                "value": {"type": "string"},
                "submit": {"type": "boolean", "description": "Press Enter after typing.", "default": False},
            },
            "required": ["value"],
        },
    },
    {
        "name": "wait",
        "description": "Wait for a selector to appear, a navigation to settle, or a fixed number of seconds.",
        "input_schema": {
            "type": "object",
            "properties": {
                "selector": {"type": "string"},
                "seconds": {"type": "number", "description": "Fixed delay (max 15s)."},
                "state": {"type": "string", "enum": ["visible", "attached", "hidden", "detached"], "default": "visible"},
            },
        },
    },
    {
        "name": "extract",
        "description": (
            "Return the visible text of one or more elements for reasoning/reporting. "
            "Use 'selector' to scope; omit to return the page's visible text (truncated)."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "selector": {"type": "string"},
                "limit": {"type": "integer", "default": 4000},
            },
        },
    },
    {
        "name": "screenshot",
        "description": "Take a screenshot of the current page. Screenshots are auto-captured after most actions; use this only if an explicit snapshot is needed.",
        "input_schema": {"type": "object", "properties": {}},
    },
    {
        "name": "done",
        "description": "Signal that the job is complete. Include a brief summary and the structured result data (if any).",
        "input_schema": {
            "type": "object",
            "properties": {
                "summary": {"type": "string"},
                "data": {"type": "object", "description": "Structured result payload to store on the run."},
            },
            "required": ["summary"],
        },
    },
    {
        "name": "fail",
        "description": "Abort the job with a reason. Use when the goal cannot be achieved (e.g. login wall without credentials).",
        "input_schema": {
            "type": "object",
            "properties": {"reason": {"type": "string"}},
            "required": ["reason"],
        },
    },
]


def _resolve_locator(page: Page, args: dict[str, Any]) -> Locator:
    role = args.get("role")
    name = args.get("name")
    text = args.get("text")
    label = args.get("label")
    selector = args.get("selector")
    if role:
        return page.get_by_role(role, name=name) if name else page.get_by_role(role)
    if label:
        return page.get_by_label(label)
    if text:
        return page.get_by_text(text, exact=False).first
    if selector:
        return page.locator(selector).first
    raise ValueError("No targeting arg provided (need role/label/text/selector)")


def _redact_placeholders(value: str) -> str:
    return CREDENTIAL_PATTERN.sub(lambda m: f"<{m.group(1)}>", value)


def _describe_target(args: dict[str, Any]) -> str:
    for key in ("role", "name", "label", "text", "selector"):
        if args.get(key):
            if key == "role" and args.get("name"):
                return f"{args['role']}: {args['name']}"
            return f"{key}={args[key]!r}"
    return "<unknown>"


class ToolExecutor:
    def __init__(self, page: Page, credential: dict[str, str] | None):
        self.page = page
        self.credential = credential or {}
        self.done = False
        self.done_summary: str | None = None
        self.done_data: dict[str, Any] | None = None
        self.failed = False
        self.fail_reason: str | None = None

    async def run(self, name: str, args: dict[str, Any]) -> tuple[str, str, str]:
        """Returns (detail, result, action) — detail/result are for the step log;
        action is one of navigate/click/type/wait/extract/screenshot/done/fail."""
        match name:
            case "navigate":
                return await self._navigate(args)
            case "click":
                return await self._click(args)
            case "type":
                return await self._type(args)
            case "wait":
                return await self._wait(args)
            case "extract":
                return await self._extract(args)
            case "screenshot":
                return ("explicit snapshot", "Captured", "screenshot")
            case "done":
                self.done = True
                self.done_summary = args.get("summary") or "Complete"
                self.done_data = args.get("data")
                return (self.done_summary, "Complete", "done")
            case "fail":
                self.failed = True
                self.fail_reason = args.get("reason") or "Aborted"
                return (self.fail_reason, "Aborted", "error")
            case _:
                raise ValueError(f"Unknown tool: {name}")

    async def _navigate(self, args) -> tuple[str, str, str]:
        url = args["url"]
        resp = await self.page.goto(url, wait_until="domcontentloaded", timeout=30_000)
        status = resp.status if resp else "?"
        return (url, f"Navigated ({status})", "navigate")

    async def _click(self, args) -> tuple[str, str, str]:
        loc = _resolve_locator(self.page, args)
        await loc.click(timeout=10_000)
        return (_describe_target(args), "Clicked", "click")

    async def _type(self, args) -> tuple[str, str, str]:
        value = args.get("value", "")
        had_credential = bool(CREDENTIAL_PATTERN.search(value))
        if had_credential:
            def sub(match: re.Match) -> str:
                kind = match.group(1)
                if kind not in self.credential:
                    raise ValueError(f"Job references {{{{credential.{kind}}}}} but no credential is attached")
                return self.credential[kind]
            real_value = CREDENTIAL_PATTERN.sub(sub, value)
        else:
            real_value = value

        loc = _resolve_locator(self.page, args)
        await loc.fill(real_value, timeout=10_000)
        if args.get("submit"):
            await loc.press("Enter")

        # Never log the real value if a credential was used
        detail_value = "<credentials>" if had_credential else real_value
        if len(detail_value) > 80:
            detail_value = detail_value[:77] + "..."
        detail = f"{_describe_target(args)} := {detail_value}"
        result = "Typed credentials" if had_credential else "Typed"
        if args.get("submit"):
            result += " + Enter"
        return (detail, result, "type")

    async def _wait(self, args) -> tuple[str, str, str]:
        selector = args.get("selector")
        seconds = args.get("seconds")
        state = args.get("state", "visible")
        if selector:
            try:
                await self.page.wait_for_selector(selector, state=state, timeout=15_000)
                return (f"selector {selector!r} -> {state}", "Visible", "wait")
            except PWTimeout:
                return (f"selector {selector!r} -> {state}", "Timeout", "wait")
        delay = max(0.1, min(float(seconds or 1), 15.0))
        await asyncio.sleep(delay)
        return (f"{delay}s", f"Waited {delay}s", "wait")

    async def _extract(self, args) -> tuple[str, str, str]:
        limit = int(args.get("limit") or 4000)
        selector = args.get("selector")
        if selector:
            texts = await self.page.locator(selector).all_inner_texts()
            text = "\n---\n".join(texts)
        else:
            text = await self.page.evaluate("() => document.body.innerText")
        snippet = text[:limit]
        detail = f"selector={selector!r}" if selector else "page.body.innerText"
        result_preview = snippet.replace("\n", " ")[:120]
        return (detail, f"{len(snippet)} chars: {result_preview}", "extract")
