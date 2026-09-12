"""
Memory Manager — Unified interface for all memory systems.

Short-term:  Redis — last N conversation turns (fast, temporary)
Long-term:   PostgreSQL — user preferences, facts, project history
Entity:      PostgreSQL — named entities and their relationships
Vector:      pgvector — semantic similarity search over memories
"""

import json
from typing import Optional
import structlog

from memory.short_term import ShortTermMemory
from memory.long_term import LongTermMemory
from config import Settings

log = structlog.get_logger()


class MemoryManager:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.short_term = ShortTermMemory(settings)
        self.long_term = LongTermMemory(settings)

    async def initialize(self):
        """Connect to databases."""
        await self.short_term.connect()
        await self.long_term.connect()
        log.info("memory_initialized")

    async def close(self):
        await self.short_term.close()
        await self.long_term.close()

    # ── Short-term ────────────────────────────────────────────────────────────
    async def get_short_term(self, session_id: str) -> list[dict]:
        """Get recent conversation messages."""
        return await self.short_term.get_messages(session_id)

    async def add_to_short_term(self, session_id: str, messages: list[dict]):
        """Add messages to short-term memory."""
        await self.short_term.add_messages(session_id, messages)

    # ── Long-term ────────────────────────────────────────────────────────────
    async def get_user_profile(self, session_id: str) -> dict:
        """Get user preferences and profile."""
        return await self.long_term.get_profile(session_id)

    async def search_long_term(self, query: str, limit: int = 5) -> list[str]:
        """Semantic search over long-term memories."""
        return await self.long_term.semantic_search(query, limit)

    async def extract_and_save_facts(
        self, user_message: str, assistant_response: str, session_id: str
    ):
        """
        Extract facts about the user from the conversation and store them.
        Example: "I prefer Python" → saves "user prefers Python" as a fact.
        """
        # Simple keyword-based fact extraction for now
        # TODO: Use LLM to extract structured facts
        facts_to_save = []

        preference_markers = ["i prefer", "i like", "i use", "i'm using", "i work with", "my"]
        combined = user_message.lower()
        for marker in preference_markers:
            if marker in combined:
                facts_to_save.append(user_message.strip())
                break

        for fact in facts_to_save:
            await self.long_term.save_fact(session_id, fact)
