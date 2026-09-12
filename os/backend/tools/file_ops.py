"""
File Operations Tools — Read, write, and list files in the agent's workspace.

All paths are sandboxed to the workspace directory for safety.
"""

import os
import aiofiles
from pathlib import Path
from tools.base import BaseTool
from config import Settings
import structlog

log = structlog.get_logger()

# Agent workspace — all file operations are restricted to this directory
WORKSPACE_DIR = Path(os.getcwd()) / "workspace"


def _safe_path(path_str: str) -> Path:
    """Ensure path is within workspace (prevent path traversal attacks)."""
    WORKSPACE_DIR.mkdir(parents=True, exist_ok=True)
    resolved = (WORKSPACE_DIR / path_str).resolve()
    if not str(resolved).startswith(str(WORKSPACE_DIR.resolve())):
        raise PermissionError(f"Access denied: path outside workspace: {path_str}")
    return resolved


class ReadFileTool(BaseTool):
    name = "read_file"
    description = "Read the contents of a file in the workspace."
    parameters = {
        "path": {"type": "string", "description": "File path relative to workspace", "required": True},
    }

    async def execute(self, path: str) -> str:
        try:
            safe = _safe_path(path)
            if not safe.exists():
                return f"File not found: {path}"
            if safe.stat().st_size > 100_000:  # 100KB limit
                return f"File too large to read (>{100}KB). Use a specific line range."
            async with aiofiles.open(safe, "r", encoding="utf-8", errors="replace") as f:
                content = await f.read()
            log.info("read_file", path=path, size=len(content))
            return f"Contents of {path}:\n```\n{content}\n```"
        except Exception as e:
            return f"Error reading {path}: {str(e)}"


class WriteFileTool(BaseTool):
    name = "write_file"
    description = "Create or overwrite a file in the workspace with the given content."
    parameters = {
        "path": {"type": "string", "description": "File path relative to workspace", "required": True},
        "content": {"type": "string", "description": "File content to write", "required": True},
    }

    async def execute(self, path: str, content: str) -> str:
        try:
            safe = _safe_path(path)
            safe.parent.mkdir(parents=True, exist_ok=True)
            async with aiofiles.open(safe, "w", encoding="utf-8") as f:
                await f.write(content)
            log.info("write_file", path=path, size=len(content))
            return f"✅ Successfully wrote {len(content)} characters to {path}"
        except Exception as e:
            return f"Error writing {path}: {str(e)}"


class ListDirectoryTool(BaseTool):
    name = "list_directory"
    description = "List files and directories in the workspace."
    parameters = {
        "path": {"type": "string", "description": "Directory path (default: workspace root)", "required": False},
    }

    async def execute(self, path: str = ".") -> str:
        try:
            safe = _safe_path(path)
            if not safe.exists():
                return f"Directory not found: {path}"

            lines = [f"Contents of {path}:"]
            for item in sorted(safe.iterdir()):
                rel = item.relative_to(WORKSPACE_DIR)
                if item.is_dir():
                    lines.append(f"  📁 {rel}/")
                else:
                    size = item.stat().st_size
                    lines.append(f"  📄 {rel} ({size} bytes)")

            return "\n".join(lines)
        except Exception as e:
            return f"Error listing {path}: {str(e)}"
