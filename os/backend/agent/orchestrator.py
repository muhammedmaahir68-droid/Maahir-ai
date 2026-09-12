"""
Agent Orchestrator — The Heart of Maahir AI OS
================================================
Implements the core agentic loop:

  USER MESSAGE
       │
       ▼
  Intent Detection
       │
       ▼
  Task Planner  ──────────── produces a step-by-step plan
       │
       ▼
  ┌─── Executor Loop ───────────────────────────────────┐
  │                                                     │
  │   LLM Reasoning ──► Tool Selection ──► Tool Call   │
  │         ▲                                  │        │
  │         └──────── Observe Result ──────────┘        │
  │                                                     │
  └─────────────────────────────────────────────────────┘
       │
       ▼
  Evaluator  (is the answer correct and complete?)
       │
    ┌──┴──┐
   YES    NO
    │      └──► Self-Correct ──► Executor Loop (retry)
    ▼
  Final Answer (streamed back to user)
"""

import json
import time
from typing import Any, Callable, Awaitable, Optional
import structlog

from agent.planner import TaskPlanner, TaskPlan
from agent.executor import ToolExecutor
from agent.evaluator import ResponseEvaluator
from models.router import ModelRouter
from memory.manager import MemoryManager
from tools.registry import ToolRegistry
from config import Settings

log = structlog.get_logger()


class AgentOrchestrator:
    """
    The central coordinator that runs the full Plan → Execute → Evaluate → Correct loop.
    """

    def __init__(
        self,
        settings: Settings,
        memory: MemoryManager,
        stream_callback: Callable[[dict], Awaitable[None]],
    ):
        self.settings = settings
        self.memory = memory
        self.stream = stream_callback

        # Initialize sub-components
        self.model_router = ModelRouter(settings)
        self.tool_registry = ToolRegistry(settings)
        self.planner = TaskPlanner(self.model_router)
        self.executor = ToolExecutor(self.tool_registry, stream_callback)
        self.evaluator = ResponseEvaluator(self.model_router)

    async def run(
        self,
        user_message: str,
        conversation_id: str,
        session_id: str,
    ) -> str:
        """
        Main entry point. Takes user message, runs agent loop, returns final answer.
        """
        start_time = time.time()
        log.info("agent_start", message=user_message[:100], conversation_id=conversation_id)

        # ── 1. Load context from memory ─────────────────────────────────────
        await self.stream({"type": "thinking", "content": "Loading context from memory..."})

        short_term = await self.memory.get_short_term(session_id)
        user_profile = await self.memory.get_user_profile(session_id)
        relevant_memories = await self.memory.search_long_term(user_message, limit=5)

        context = self._build_context(user_profile, relevant_memories, short_term)

        # ── 2. Decide if we need tools or can answer directly ───────────────
        needs_tools = await self._needs_tools(user_message, context)

        if not needs_tools:
            # Simple conversational answer — no tool loop needed
            await self.stream({"type": "thinking", "content": "Generating response..."})
            answer = await self.model_router.complete(
                system=self._system_prompt(context),
                messages=short_term + [{"role": "user", "content": user_message}],
                stream_callback=lambda t: self.stream({"type": "token", "content": t}),
            )
        else:
            # ── 3. Create task plan ──────────────────────────────────────────
            await self.stream({"type": "thinking", "content": "Planning tasks..."})

            plan = await self.planner.create_plan(
                user_message=user_message,
                context=context,
                available_tools=self.tool_registry.get_tool_schemas(),
            )

            await self.stream({"type": "plan", "steps": [s.dict() for s in plan.steps]})

            # ── 4. Execute plan steps ────────────────────────────────────────
            answer = await self._execute_with_retry(
                user_message=user_message,
                plan=plan,
                context=context,
                short_term=short_term,
            )

        # ── 5. Save to memory ────────────────────────────────────────────────
        await self.memory.add_to_short_term(
            session_id,
            [
                {"role": "user", "content": user_message},
                {"role": "assistant", "content": answer},
            ],
        )
        await self.memory.extract_and_save_facts(user_message, answer, session_id)

        elapsed = round(time.time() - start_time, 2)
        log.info("agent_done", elapsed=elapsed, conversation_id=conversation_id)

        return answer

    async def _execute_with_retry(
        self,
        user_message: str,
        plan: TaskPlan,
        context: str,
        short_term: list,
    ) -> str:
        """Run the executor loop with evaluation and self-correction."""
        for attempt in range(self.settings.agent_max_retries):
            result = await self.executor.run(
                user_message=user_message,
                plan=plan,
                system_prompt=self._system_prompt(context),
                conversation_history=short_term,
                model_router=self.model_router,
                max_steps=self.settings.agent_max_steps,
            )

            # Evaluate quality
            evaluation = await self.evaluator.evaluate(
                user_message=user_message,
                agent_response=result.final_answer,
                tool_calls_made=result.tool_calls,
            )

            if evaluation.passed:
                log.info("evaluation_passed", attempt=attempt + 1)
                return result.final_answer
            else:
                log.warning(
                    "evaluation_failed",
                    attempt=attempt + 1,
                    reason=evaluation.reason,
                )
                await self.stream({
                    "type": "thinking",
                    "content": f"🔄 Self-correcting (attempt {attempt + 2}/{self.settings.agent_max_retries}): {evaluation.reason}",
                })
                # Feed the failure reason back into the plan for retry
                plan = await self.planner.refine_plan(plan, evaluation.reason)

        return result.final_answer  # Return best effort after max retries

    def _system_prompt(self, context: str) -> str:
        return f"""You are Maahir AI — an advanced agentic AI assistant with the following capabilities:
- Planning and executing multi-step tasks autonomously
- Using tools: web search, code execution, file operations, browser automation, git
- Remembering user preferences and history
- Reasoning through complex problems step by step

{context}

IMPORTANT RULES:
- Always think step by step before acting
- Use the minimum number of tool calls needed
- If a tool fails, analyze the error and try a different approach
- Never expose sensitive credentials or private data
- For dangerous operations (delete, deploy, send), ask for user confirmation first
- Be concise in your responses but thorough in your tool usage
"""

    def _build_context(
        self,
        user_profile: dict,
        memories: list[str],
        conversation: list[dict],
    ) -> str:
        parts = []
        if user_profile:
            parts.append(f"USER PROFILE:\n{json.dumps(user_profile, indent=2)}")
        if memories:
            parts.append(f"RELEVANT MEMORIES:\n" + "\n".join(f"- {m}" for m in memories))
        return "\n\n".join(parts) if parts else ""

    async def _needs_tools(self, message: str, context: str) -> bool:
        """Quickly determine if this message requires tool use."""
        tool_keywords = [
            "search", "find", "look up", "browse", "website", "url",
            "run", "execute", "code", "script", "terminal", "command",
            "file", "read", "write", "create", "build", "deploy",
            "git", "clone", "commit", "push",
            "calculate", "math", "solve",
            "weather", "news", "current", "latest", "today",
            "download", "fetch",
        ]
        msg_lower = message.lower()
        return any(kw in msg_lower for kw in tool_keywords)
