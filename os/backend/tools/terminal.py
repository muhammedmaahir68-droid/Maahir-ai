"""
Terminal Tool — Execute shell commands in the agent's workspace.

Security: Commands run in the workspace directory only.
Blocked commands: rm -rf /, sudo, chmod 777, etc.

Use for: npm install, git commands, build tools, package managers.
"""

import asyncio
import os
import shlex
from pathlib import Path
from tools.base import BaseTool
from config import Settings
import structlog

log = structlog.get_logger()

WORKSPACE_DIR = Path(os.getcwd()) / "workspace"
BLOCKED_PATTERNS = [
    "rm -rf /", "rm -rf /*", ":(){ :|:& };:",  # Fork bomb
    "sudo rm", "chmod 777 /", "format c:",
    "del /f /s /q c:\\",  # Windows nuke
    "> /dev/sda",
]
MAX_OUTPUT = 20_000
COMMAND_TIMEOUT = 60


class TerminalTool(BaseTool):
    name = "execute_terminal"
    description = "Execute a shell/terminal command in the workspace. Use for running npm, git, pip, build tools, file operations, etc."
    parameters = {
        "command": {"type": "string", "description": "Shell command to execute", "required": True},
        "working_dir": {"type": "string", "description": "Working directory relative to workspace (optional)", "required": False},
        "timeout": {"type": "integer", "description": "Timeout in seconds (default: 60)", "required": False},
    }

    async def execute(
        self, command: str, working_dir: str = ".", timeout: int = COMMAND_TIMEOUT
    ) -> str:
        # Security check
        blocked = self._check_blocked(command)
        if blocked:
            return f"🚫 Command blocked for security: {blocked}"

        # Set working directory
        WORKSPACE_DIR.mkdir(parents=True, exist_ok=True)
        cwd = (WORKSPACE_DIR / working_dir).resolve()
        if not str(cwd).startswith(str(WORKSPACE_DIR.resolve())):
            return "🚫 Working directory outside workspace is not allowed"

        log.info("terminal", command=command[:200], cwd=str(cwd))

        try:
            # Use shell for complex commands (pipes, &&, etc.)
            proc = await asyncio.create_subprocess_shell(
                command,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                cwd=str(cwd),
                env={**os.environ},
            )

            try:
                stdout, stderr = await asyncio.wait_for(
                    proc.communicate(), timeout=timeout
                )
            except asyncio.TimeoutError:
                proc.kill()
                return f"⏰ Command timed out after {timeout}s: {command}"

            out = stdout.decode("utf-8", errors="replace")
            err = stderr.decode("utf-8", errors="replace")
            code = proc.returncode

            result_parts = [f"$ {command}"]
            if out:
                truncated = out[:MAX_OUTPUT]
                result_parts.append(f"stdout:\n{truncated}")
                if len(out) > MAX_OUTPUT:
                    result_parts.append(f"... [{len(out) - MAX_OUTPUT} more chars truncated]")
            if err:
                result_parts.append(f"stderr:\n{err[:5000]}")

            result_parts.append(f"Exit code: {code}")
            status = "✅" if code == 0 else "❌"
            return f"{status} {chr(10).join(result_parts)}"

        except Exception as e:
            return f"❌ Failed to execute command: {str(e)}"

    def _check_blocked(self, command: str) -> str | None:
        cmd_lower = command.lower().strip()
        for pattern in BLOCKED_PATTERNS:
            if pattern in cmd_lower:
                return f"'{pattern}' is not allowed"
        return None
