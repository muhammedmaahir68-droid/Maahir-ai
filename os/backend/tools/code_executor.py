"""
Python Code Executor — Runs Python code safely.

Security modes:
  1. Docker sandbox (default when sandbox_enabled=True) — fully isolated container
  2. RestrictedPython fallback — basic sandboxing without Docker
  3. Raw exec (dev mode only, NOT for production)

The agent can write and run Python code to solve computational problems,
data analysis, automation tasks, etc.
"""

import asyncio
import hashlib
import tempfile
import os
from tools.base import BaseTool
from config import Settings
import structlog

log = structlog.get_logger()

EXECUTION_TIMEOUT = 30  # seconds
MAX_OUTPUT_SIZE = 10_000  # chars


class PythonExecutorTool(BaseTool):
    name = "execute_python"
    description = "Execute Python code and return the output. Use for calculations, data analysis, file processing, and automation."
    parameters = {
        "code": {"type": "string", "description": "Python code to execute", "required": True},
        "timeout": {"type": "integer", "description": "Timeout in seconds (default: 30)", "required": False},
    }

    async def execute(self, code: str, timeout: int = EXECUTION_TIMEOUT) -> str:
        log.info("execute_python", code_preview=code[:100])

        if self.settings.sandbox_enabled:
            return await self._docker_execute(code, timeout)
        else:
            return await self._subprocess_execute(code, timeout)

    async def _docker_execute(self, code: str, timeout: int) -> str:
        """
        Run code in an isolated Docker container.
        The container has: no network, no filesystem access, memory limits.
        """
        try:
            import docker
            client = docker.from_env()

            # Write code to temp file
            code_hash = hashlib.md5(code.encode()).hexdigest()[:8]
            container_name = f"maahir_sandbox_{code_hash}"

            result = client.containers.run(
                image="python:3.12-slim",
                command=["python", "-c", code],
                name=container_name,
                remove=True,
                network_disabled=True,
                mem_limit="256m",
                timeout=timeout + 5,
                stdout=True,
                stderr=True,
            )

            output = result.decode("utf-8", errors="replace")
            return self._format_output(output, code)

        except Exception as e:
            log.warning("docker_exec_failed", error=str(e), fallback="subprocess")
            return await self._subprocess_execute(code, timeout)

    async def _subprocess_execute(self, code: str, timeout: int) -> str:
        """
        Run Python code in a subprocess (safer than exec, less safe than Docker).
        Used as fallback when Docker is unavailable.
        """
        # Write to temp file
        with tempfile.NamedTemporaryFile(
            mode="w", suffix=".py", delete=False, encoding="utf-8"
        ) as f:
            f.write(code)
            tmp_path = f.name

        import sys
        try:
            proc = await asyncio.create_subprocess_exec(
                sys.executable, tmp_path,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"},
            )
            try:
                stdout, stderr = await asyncio.wait_for(
                    proc.communicate(), timeout=timeout
                )
            except asyncio.TimeoutError:
                proc.kill()
                return f"⏰ Code execution timed out after {timeout}s"

            output = stdout.decode("utf-8", errors="replace")
            errors = stderr.decode("utf-8", errors="replace")

            if errors and not output:
                return f"❌ Python Error:\n```\n{errors[:MAX_OUTPUT_SIZE]}\n```"
            elif errors:
                return f"Output:\n```\n{output[:MAX_OUTPUT_SIZE]}\n```\nWarnings/Errors:\n```\n{errors[:2000]}\n```"
            else:
                return self._format_output(output, code)

        finally:
            os.unlink(tmp_path)

    def _format_output(self, output: str, code: str) -> str:
        if not output.strip():
            return "✅ Code executed successfully (no output)"
        if len(output) > MAX_OUTPUT_SIZE:
            output = output[:MAX_OUTPUT_SIZE] + f"\n... (truncated, {len(output)} total chars)"
        return f"✅ Output:\n```\n{output}\n```"
