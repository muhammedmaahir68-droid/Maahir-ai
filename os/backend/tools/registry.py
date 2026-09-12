"""
Tool Registry — Central registry for all available tools.

Tools self-register here. The registry:
- Provides JSON schemas for the LLM to understand tool capabilities
- Routes tool calls to the right implementation
- Enforces security permissions
"""

from typing import Any
from tools.base import BaseTool
from config import Settings
import structlog

log = structlog.get_logger()


class ToolRegistry:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._tools: dict[str, BaseTool] = {}
        self._register_all()

    def _register_all(self):
        """Register all available tools."""
        from tools.web_search import WebSearchTool
        from tools.file_ops import ReadFileTool, WriteFileTool, ListDirectoryTool
        from tools.code_executor import PythonExecutorTool
        from tools.terminal import TerminalTool
        from tools.browser import BrowserTool
        from tools.git_tools import GitTool

        tools = [
            WebSearchTool(self.settings),
            ReadFileTool(self.settings),
            WriteFileTool(self.settings),
            ListDirectoryTool(self.settings),
            PythonExecutorTool(self.settings),
            TerminalTool(self.settings),
            BrowserTool(self.settings),
            GitTool(self.settings),
        ]

        for tool in tools:
            self._tools[tool.name] = tool
            log.info("tool_registered", tool=tool.name)

    def get(self, name: str) -> BaseTool | None:
        return self._tools.get(name)

    def list_names(self) -> list[str]:
        return list(self._tools.keys())

    def get_tool_schemas(self) -> list[dict]:
        """Return JSON schemas for all tools (used in LLM prompt)."""
        return [tool.schema() for tool in self._tools.values()]
