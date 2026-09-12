"""
Git Tools — Repository operations for the coding agent.

Allows the agent to:
  - Clone repositories
  - Read/explore codebases
  - Commit changes
  - Check git status and diffs
"""

import asyncio
import os
from pathlib import Path
from tools.base import BaseTool
from config import Settings
import structlog

log = structlog.get_logger()

WORKSPACE_DIR = Path(os.getcwd()) / "workspace"


class GitTool(BaseTool):
    name = "git_operation"
    description = "Perform git operations: clone a repo, check status, view diff, commit changes, list files."
    parameters = {
        "operation": {"type": "string", "description": "Operation: clone | status | diff | commit | log | list_files", "required": True},
        "repo_url": {"type": "string", "description": "Repository URL (for clone)", "required": False},
        "target_dir": {"type": "string", "description": "Target directory name relative to workspace", "required": False},
        "message": {"type": "string", "description": "Commit message (for commit)", "required": False},
        "files": {"type": "string", "description": "Files to add before commit (default: all)", "required": False},
    }

    async def execute(
        self,
        operation: str,
        repo_url: str = "",
        target_dir: str = "",
        message: str = "",
        files: str = ".",
    ) -> str:
        WORKSPACE_DIR.mkdir(parents=True, exist_ok=True)
        cwd = str(WORKSPACE_DIR)

        if target_dir:
            target_path = (WORKSPACE_DIR / target_dir).resolve()
            if str(target_path).startswith(str(WORKSPACE_DIR.resolve())):
                cwd = str(target_path)

        try:
            if operation == "clone":
                if not repo_url:
                    return "repo_url required for clone"
                name = target_dir or repo_url.split("/")[-1].replace(".git", "")
                result = await self._run_git(f"git clone {repo_url} {name}", str(WORKSPACE_DIR))
                return f"✅ Cloned {repo_url} to workspace/{name}\n{result}"

            elif operation == "status":
                result = await self._run_git("git status", cwd)
                return f"Git status:\n{result}"

            elif operation == "diff":
                result = await self._run_git("git diff", cwd)
                return f"Git diff:\n{result[:5000]}" if result else "No changes"

            elif operation == "log":
                result = await self._run_git("git log --oneline -20", cwd)
                return f"Recent commits:\n{result}"

            elif operation == "commit":
                if not message:
                    return "message required for commit"
                add_result = await self._run_git(f"git add {files}", cwd)
                commit_result = await self._run_git(f'git commit -m "{message}"', cwd)
                return f"✅ Committed:\n{commit_result}"

            elif operation == "list_files":
                result = await self._run_git("git ls-files", cwd)
                return f"Repository files:\n{result[:3000]}"

            else:
                return f"Unknown git operation: {operation}"

        except Exception as e:
            return f"Git error: {str(e)}"

    async def _run_git(self, command: str, cwd: str) -> str:
        proc = await asyncio.create_subprocess_shell(
            command,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            cwd=cwd,
        )
        stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=60)
        out = stdout.decode("utf-8", errors="replace")
        err = stderr.decode("utf-8", errors="replace")

        if proc.returncode != 0 and err:
            raise RuntimeError(f"Git command failed: {err}")
        return out or err
