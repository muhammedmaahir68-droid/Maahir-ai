"""
Web Search Tool — Searches the internet.

Uses DuckDuckGo (free, no API key) by default.
Falls back to SerpAPI if configured.
"""

import httpx
from tools.base import BaseTool
from config import Settings
import structlog

log = structlog.get_logger()


class WebSearchTool(BaseTool):
    name = "web_search"
    description = "Search the internet for current information, news, facts, documentation, etc."
    parameters = {
        "query": {"type": "string", "description": "The search query", "required": True},
        "max_results": {"type": "integer", "description": "Max results to return (default: 5)", "required": False},
    }

    async def execute(self, query: str, max_results: int = 5) -> str:
        log.info("web_search", query=query[:100])
        try:
            if self.settings.serpapi_key:
                return await self._serpapi_search(query, max_results)
            else:
                return await self._ddg_search(query, max_results)
        except Exception as e:
            return f"Search failed: {str(e)}"

    async def _ddg_search(self, query: str, max_results: int) -> str:
        """DuckDuckGo search via the ddg API."""
        try:
            from duckduckgo_search import DDGS
            results = []
            with DDGS() as ddgs:
                for r in ddgs.text(query, max_results=max_results):
                    results.append(
                        f"**{r['title']}**\n{r['href']}\n{r['body']}"
                    )

            if not results:
                return f"No results found for: {query}"

            return f"Search results for '{query}':\n\n" + "\n\n---\n\n".join(results)

        except ImportError:
            return await self._ddg_html_search(query, max_results)

    async def _ddg_html_search(self, query: str, max_results: int) -> str:
        """Fallback: scrape DuckDuckGo HTML results."""
        encoded = query.replace(" ", "+")
        url = f"https://html.duckduckgo.com/html/?q={encoded}"

        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get(url, headers={"User-Agent": "Mozilla/5.0"})
            from bs4 import BeautifulSoup
            soup = BeautifulSoup(resp.text, "html.parser")

            results = []
            for result in soup.select(".result")[:max_results]:
                title_el = result.select_one(".result__title")
                snippet_el = result.select_one(".result__snippet")
                url_el = result.select_one(".result__url")

                if title_el:
                    title = title_el.get_text(strip=True)
                    snippet = snippet_el.get_text(strip=True) if snippet_el else ""
                    url = url_el.get_text(strip=True) if url_el else ""
                    results.append(f"**{title}**\n{url}\n{snippet}")

        return f"Search results for '{query}':\n\n" + "\n\n---\n\n".join(results) if results else "No results found"

    async def _serpapi_search(self, query: str, max_results: int) -> str:
        """SerpAPI search (requires API key)."""
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get(
                "https://serpapi.com/search",
                params={
                    "q": query,
                    "api_key": self.settings.serpapi_key,
                    "num": max_results,
                },
            )
            data = resp.json()
            results = []
            for r in data.get("organic_results", [])[:max_results]:
                results.append(f"**{r.get('title', '')}**\n{r.get('link', '')}\n{r.get('snippet', '')}")

        return "\n\n---\n\n".join(results) if results else "No results found"
