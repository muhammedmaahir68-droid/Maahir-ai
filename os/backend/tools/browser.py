"""
Browser Tool — Playwright-based web browser automation.

Allows the agent to:
  - Open URLs and extract content
  - Click buttons and links
  - Fill forms
  - Take screenshots
  - Interact with web applications

This is your "browser agent" capability.
"""

import asyncio
import base64
from typing import Optional
from tools.base import BaseTool
from config import Settings
import structlog

log = structlog.get_logger()


class BrowserTool(BaseTool):
    name = "browser_action"
    description = """Perform browser actions: open URLs, click elements, fill forms, take screenshots, extract text from web pages.
    Actions: open_url, click, type_text, screenshot, extract_text, go_back, scroll"""
    parameters = {
        "action": {"type": "string", "description": "Action to perform: open_url | click | type_text | screenshot | extract_text | go_back | scroll", "required": True},
        "url": {"type": "string", "description": "URL to open (for open_url action)", "required": False},
        "selector": {"type": "string", "description": "CSS selector or text to click/type into", "required": False},
        "text": {"type": "string", "description": "Text to type (for type_text action)", "required": False},
    }

    def __init__(self, settings: Settings):
        super().__init__(settings)
        self._browser = None
        self._page = None

    async def execute(
        self,
        action: str,
        url: str = "",
        selector: str = "",
        text: str = "",
    ) -> str:
        try:
            return await self._perform_action(action, url, selector, text)
        except Exception as e:
            log.error("browser_error", action=action, error=str(e))
            return f"Browser error: {str(e)}"

    async def _perform_action(self, action: str, url: str, selector: str, text: str) -> str:
        from playwright.async_api import async_playwright

        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            context = await browser.new_context(
                viewport={"width": 1280, "height": 720},
                user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            )
            page = await context.new_page()

            try:
                if action == "open_url":
                    if not url:
                        return "URL required for open_url action"
                    await page.goto(url, timeout=30000, wait_until="domcontentloaded")
                    title = await page.title()
                    text_content = await page.inner_text("body")
                    truncated = text_content[:3000]
                    return f"Opened: {url}\nTitle: {title}\n\nPage content:\n{truncated}"

                elif action == "extract_text":
                    if url:
                        await page.goto(url, timeout=30000, wait_until="domcontentloaded")
                    content = await page.inner_text("body")
                    return f"Extracted text ({len(content)} chars):\n{content[:5000]}"

                elif action == "screenshot":
                    screenshot_bytes = await page.screenshot(full_page=False)
                    b64 = base64.b64encode(screenshot_bytes).decode()
                    return f"Screenshot taken. Base64 data: data:image/png;base64,{b64[:100]}... (truncated for display)"

                elif action == "click":
                    if not selector:
                        return "Selector required for click action"
                    await page.click(selector, timeout=5000)
                    return f"✅ Clicked element: {selector}"

                elif action == "type_text":
                    if not selector or not text:
                        return "Both selector and text required for type_text"
                    await page.fill(selector, text)
                    return f"✅ Typed '{text[:50]}' into {selector}"

                elif action == "go_back":
                    await page.go_back()
                    return f"✅ Navigated back to: {page.url}"

                elif action == "scroll":
                    await page.evaluate("window.scrollBy(0, 500)")
                    return "✅ Scrolled down 500px"

                else:
                    return f"Unknown action: {action}. Use: open_url, click, type_text, screenshot, extract_text, go_back, scroll"

            finally:
                await browser.close()
