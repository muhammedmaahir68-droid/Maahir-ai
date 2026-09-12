"""
Tool Executor — Runs the agentic loop.

Implements the ReAct pattern (Reason → Act → Observe → Repeat):
  For each step in the plan:
    1. LLM reasons about what to do
    2. LLM selects and calls a tool
    3. Observe the tool result
    4. Feed result back to LLM
    5. Repeat until plan is complete

This is the core "intelligence" loop of your agent.
"""

import json
import time
from dataclasses import dataclass, field
from typing import Any, Callable, Awaitable
import structlog

from agent.planner import TaskPlan, TaskStep
from tools.registry import ToolRegistry
from models.router import ModelRouter

log = structlog.get_logger()


@dataclass
class ToolCall:
    tool_name: str
    arguments: dict
    result: Any
    success: bool
    duration_ms: int


@dataclass
class ExecutionResult:
    final_answer: str
    tool_calls: list[ToolCall] = field(default_factory=list)
    steps_completed: int = 0
    success: bool = True


REACT_SYSTEM = """You are an AI assistant with access to tools. Use them to complete the task.

For each step, respond in this EXACT format:
THOUGHT: [your reasoning about what to do next]
ACTION: [tool_name]
ARGS: [JSON object with tool arguments]

When you have enough information to answer, respond:
THOUGHT: I have gathered enough information to answer.
FINAL_ANSWER: [your complete response to the user]

Available tools:
{tool_schemas}

Current context:
{context}
"""


class ToolExecutor:
    def __init__(
        self,
        tool_registry: ToolRegistry,
        stream_callback: Callable[[dict], Awaitable[None]],
    ):
        self.registry = tool_registry
        self.stream = stream_callback

    async def run(
        self,
        user_message: str,
        plan: TaskPlan,
        system_prompt: str,
        conversation_history: list[dict],
        model_router: ModelRouter,
        max_steps: int = 15,
    ) -> ExecutionResult:
        """
        Execute the agent loop until the task is complete or max_steps reached.
        """
        tool_schemas = json.dumps(self.registry.get_tool_schemas(), indent=2)
        messages = list(conversation_history)
        messages.append({"role": "user", "content": user_message})

        tool_calls_made: list[ToolCall] = []
        step_count = 0

        # Add plan context to the system prompt
        plan_context = f"\nTask plan:\n" + "\n".join(
            f"  Step {s.id}: {s.task}" for s in plan.steps
        ) if plan.steps else ""

        react_system = REACT_SYSTEM.format(
            tool_schemas=tool_schemas,
            context=system_prompt + plan_context,
        )

        while step_count < max_steps:
            step_count += 1
            await self.stream({
                "type": "thinking",
                "content": f"Step {step_count}: reasoning...",
            })

            # Get LLM's next action
            response = await model_router.complete(
                system=react_system,
                messages=messages,
                temperature=0.7,
            )

            # Parse the ReAct response
            parsed = self._parse_react_response(response)

            if parsed["type"] == "final_answer":
                # Agent is done
                return ExecutionResult(
                    final_answer=parsed["content"],
                    tool_calls=tool_calls_made,
                    steps_completed=step_count,
                    success=True,
                )

            elif parsed["type"] == "action":
                tool_name = parsed["tool"]
                tool_args = parsed["args"]
                thought = parsed.get("thought", "")

                if thought:
                    await self.stream({"type": "thinking", "content": thought})

                # Notify frontend of tool call
                await self.stream({
                    "type": "tool_call",
                    "tool": tool_name,
                    "args": tool_args,
                })

                # Execute the tool
                start = time.time()
                tool_result, success = await self._execute_tool(tool_name, tool_args)
                duration_ms = int((time.time() - start) * 1000)

                tool_calls_made.append(ToolCall(
                    tool_name=tool_name,
                    arguments=tool_args,
                    result=tool_result,
                    success=success,
                    duration_ms=duration_ms,
                ))

                result_str = str(tool_result) if success else f"ERROR: {tool_result}"

                # Notify frontend of result
                await self.stream({
                    "type": "tool_result",
                    "tool": tool_name,
                    "result": result_str[:2000],  # Truncate for UI
                    "success": success,
                })

                # Add to conversation so LLM sees the result
                messages.append({"role": "assistant", "content": response})
                messages.append({
                    "role": "user",
                    "content": f"Tool '{tool_name}' result:\n{result_str}",
                })

            else:
                # Couldn't parse — treat as final answer
                return ExecutionResult(
                    final_answer=response,
                    tool_calls=tool_calls_made,
                    steps_completed=step_count,
                )

        # Hit max steps — return best available answer
        log.warning("max_steps_reached", max_steps=max_steps)
        return ExecutionResult(
            final_answer="I've completed the maximum number of steps. Here's what I found:\n\n" + self._summarize_tool_calls(tool_calls_made),
            tool_calls=tool_calls_made,
            steps_completed=step_count,
            success=False,
        )

    async def _execute_tool(self, tool_name: str, args: dict) -> tuple[Any, bool]:
        """Execute a tool by name with error handling."""
        tool = self.registry.get(tool_name)
        if not tool:
            return f"Unknown tool: {tool_name}. Available: {self.registry.list_names()}", False

        try:
            result = await tool.execute(**args)
            return result, True
        except Exception as e:
            err_msg = str(e) or repr(e)
            log.error("tool_execution_error", tool=tool_name, error=err_msg)
            return f"Error executing {tool_name}: {err_msg}", False

    def _parse_react_response(self, response: str) -> dict:
        """Parse the ReAct format response from LLM."""
        lines = response.strip().split("\n")
        result = {"type": "unknown", "thought": ""}

        thought_lines = []
        i = 0
        while i < len(lines):
            line = lines[i].strip()

            if line.startswith("THOUGHT:"):
                thought_lines.append(line[8:].strip())

            elif line.startswith("FINAL_ANSWER:"):
                content = line[13:].strip()
                # Collect remaining lines as part of the answer
                for j in range(i + 1, len(lines)):
                    content += "\n" + lines[j]
                return {
                    "type": "final_answer",
                    "content": content.strip(),
                    "thought": " ".join(thought_lines),
                }

            elif line.startswith("ACTION:"):
                tool_name = line[7:].strip()
                # Look for ARGS on next line(s)
                args = {}
                for j in range(i + 1, len(lines)):
                    if lines[j].strip().startswith("ARGS:"):
                        args_str = lines[j][5:].strip()
                        # Collect multi-line JSON
                        while j + 1 < len(lines) and not lines[j + 1].strip().startswith(("THOUGHT:", "ACTION:", "FINAL_ANSWER:")):
                            j += 1
                            args_str += "\n" + lines[j]
                        try:
                            args = json.loads(args_str)
                        except json.JSONDecodeError:
                            args = {}
                        break

                return {
                    "type": "action",
                    "tool": tool_name,
                    "args": args,
                    "thought": " ".join(thought_lines),
                }
            i += 1

        # No structured format — treat whole response as final answer
        return {"type": "final_answer", "content": response, "thought": ""}

    def _summarize_tool_calls(self, calls: list[ToolCall]) -> str:
        if not calls:
            return "No tools were called."
        lines = [f"- {c.tool_name}: {'✅' if c.success else '❌'} ({c.duration_ms}ms)" for c in calls]
        return "\n".join(lines)
