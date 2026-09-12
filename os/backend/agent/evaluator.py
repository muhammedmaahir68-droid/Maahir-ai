"""
Response Evaluator — Checks if the agent's answer is correct and complete.

Acts as a "second LLM" that critiques the primary agent's work.
If evaluation fails, the orchestrator triggers a retry with the failure reason.
"""

from dataclasses import dataclass
from models.router import ModelRouter
import structlog

log = structlog.get_logger()


@dataclass
class EvaluationResult:
    passed: bool
    score: float          # 0.0 - 1.0
    reason: str
    suggestions: list[str]


EVALUATOR_PROMPT = """You are an evaluation AI. Judge whether the agent's response adequately answers the user's request.

User's request: {user_message}

Agent's response: {agent_response}

Tools called: {tool_calls}

Evaluate on these criteria:
1. COMPLETENESS: Does it fully answer the question?
2. ACCURACY: Is the information correct (as far as you can tell)?
3. RELEVANCE: Is it on-topic?
4. ACTIONABILITY: Did it actually do what was asked (not just say it would)?

Respond with ONLY this JSON:
{{
  "passed": true/false,
  "score": 0.0-1.0,
  "reason": "brief explanation",
  "suggestions": ["suggestion if failed"]
}}

Pass if score >= 0.7. Be lenient for creative or complex tasks.
"""


class ResponseEvaluator:
    def __init__(self, model_router: ModelRouter):
        self.model_router = model_router

    async def evaluate(
        self,
        user_message: str,
        agent_response: str,
        tool_calls_made: list,
    ) -> EvaluationResult:
        """
        Evaluate the agent's response quality.
        Uses a fast/cheap model for evaluation to save tokens.
        """
        tools_summary = ", ".join(
            f"{c.tool_name}({'✅' if c.success else '❌'})"
            for c in tool_calls_made
        ) if tool_calls_made else "none"

        prompt = EVALUATOR_PROMPT.format(
            user_message=user_message[:500],
            agent_response=agent_response[:1000],
            tool_calls=tools_summary,
        )

        try:
            response = await self.model_router.complete(
                system="You are a strict but fair evaluation AI. Only respond with JSON.",
                messages=[{"role": "user", "content": prompt}],
                temperature=0.1,  # Very deterministic for evaluation
                prefer_fast=True,  # Use cheaper model for evaluation
            )

            import json as _json
            # Extract JSON from the response text
            text = response
            if "```json" in text:
                text = text[text.find("```json")+7:text.rfind("```")]
            elif "```" in text:
                text = text[text.find("```")+3:text.rfind("```")]
            start, end = text.find("{"), text.rfind("}") + 1
            data = _json.loads(text[start:end]) if start >= 0 and end > start else {}

            return EvaluationResult(
                passed=data.get("passed", True),
                score=float(data.get("score", 0.8)),
                reason=data.get("reason", ""),
                suggestions=data.get("suggestions", []),
            )

        except Exception as e:
            log.warning("evaluator_error", error=str(e))
            # On evaluator error, assume passed (fail-open)
            return EvaluationResult(passed=True, score=0.8, reason="Evaluation skipped", suggestions=[])
