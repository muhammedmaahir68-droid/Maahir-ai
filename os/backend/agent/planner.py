"""
Task Planner — Converts user intent into a structured task graph.

Example output for "Build a React todo app and run it":
{
  "goal": "Build a React todo app and run it",
  "steps": [
    {"id": 1, "task": "Create React project with create-react-app", "tool": "execute_terminal", "depends_on": []},
    {"id": 2, "task": "Write TodoApp component", "tool": "write_file", "depends_on": [1]},
    {"id": 3, "task": "Install dependencies", "tool": "execute_terminal", "depends_on": [2]},
    {"id": 4, "task": "Run npm start and check output", "tool": "execute_terminal", "depends_on": [3]}
  ]
}
"""

import json
from typing import Optional
from pydantic import BaseModel
import structlog

from models.router import ModelRouter

log = structlog.get_logger()


class TaskStep(BaseModel):
    id: int
    task: str
    tool: Optional[str] = None
    depends_on: list[int] = []
    status: str = "pending"  # pending | running | done | failed
    result: Optional[str] = None


class TaskPlan(BaseModel):
    goal: str
    steps: list[TaskStep]
    reasoning: str = ""


PLANNER_PROMPT = """You are a task planning AI. Given a user's request, break it down into concrete, executable steps.

Available tools:
{tool_schemas}

User request: {user_message}

Respond with ONLY a valid JSON object in this exact format:
{{
  "goal": "brief description of overall goal",
  "reasoning": "why you chose these steps",
  "steps": [
    {{
      "id": 1,
      "task": "what to do in this step",
      "tool": "tool_name_or_null",
      "depends_on": []
    }}
  ]
}}

RULES:
- If no tools are needed (simple Q&A), return steps: []
- Each step should be specific and actionable
- List tool dependencies correctly
- Maximum 10 steps
- Use snake_case tool names from the available tools list
"""


class TaskPlanner:
    def __init__(self, model_router: ModelRouter):
        self.model_router = model_router

    async def create_plan(
        self,
        user_message: str,
        context: str,
        available_tools: list[dict],
    ) -> TaskPlan:
        """Ask the LLM to produce a structured task plan."""
        tool_schemas_str = json.dumps(
            [{"name": t["name"], "description": t["description"]} for t in available_tools],
            indent=2,
        )

        prompt = PLANNER_PROMPT.format(
            tool_schemas=tool_schemas_str,
            user_message=user_message,
        )

        try:
            response = await self.model_router.complete(
                system=context or "You are a planning assistant.",
                messages=[{"role": "user", "content": prompt}],
                temperature=0.3,  # Low temp for deterministic plans
            )

            # Extract JSON from response
            data = self._extract_json(response)
            plan = TaskPlan(
                goal=data.get("goal", user_message),
                reasoning=data.get("reasoning", ""),
                steps=[TaskStep(**s) for s in data.get("steps", [])],
            )
            log.info("plan_created", goal=plan.goal, num_steps=len(plan.steps))
            return plan

        except Exception as e:
            log.error("planner_error", error=str(e))
            # Fallback: single-step direct answer
            return TaskPlan(
                goal=user_message,
                steps=[TaskStep(id=1, task=user_message, tool=None)],
            )

    async def refine_plan(self, original_plan: TaskPlan, failure_reason: str) -> TaskPlan:
        """Refine a plan after an evaluation failure."""
        prompt = f"""The previous plan failed.

Original goal: {original_plan.goal}
Original steps: {json.dumps([s.dict() for s in original_plan.steps], indent=2)}
Failure reason: {failure_reason}

Create an improved plan that addresses the failure. Return ONLY valid JSON with the same format."""

        response = await self.model_router.complete(
            system="You are a planning assistant that learns from failures.",
            messages=[{"role": "user", "content": prompt}],
            temperature=0.3,
        )

        try:
            data = self._extract_json(response)
            return TaskPlan(
                goal=data.get("goal", original_plan.goal),
                reasoning=data.get("reasoning", ""),
                steps=[TaskStep(**s) for s in data.get("steps", [])],
            )
        except Exception:
            return original_plan

    def _extract_json(self, text: str) -> dict:
        """Extract JSON object from LLM response (handles markdown code blocks)."""
        # Try to find JSON in code blocks first
        if "```json" in text:
            start = text.find("```json") + 7
            end = text.find("```", start)
            text = text[start:end].strip()
        elif "```" in text:
            start = text.find("```") + 3
            end = text.find("```", start)
            text = text[start:end].strip()

        # Find first { and last }
        start = text.find("{")
        end = text.rfind("}") + 1
        if start >= 0 and end > start:
            return json.loads(text[start:end])

        return {}
