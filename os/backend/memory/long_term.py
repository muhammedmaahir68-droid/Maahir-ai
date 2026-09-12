"""
Long-Term Memory — PostgreSQL-backed persistent memory.

Stores:
  - User facts/preferences
  - Project context
  - Semantic embeddings for vector search (pgvector)

Schema is created automatically on first connect.
"""

import json
from typing import Optional
import structlog

from config import Settings

log = structlog.get_logger()

SCHEMA = """
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS user_facts (
    id          SERIAL PRIMARY KEY,
    session_id  TEXT NOT NULL,
    fact        TEXT NOT NULL,
    embedding   vector(768),
    created_at  TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_profiles (
    session_id  TEXT PRIMARY KEY,
    profile     JSONB NOT NULL DEFAULT '{}',
    updated_at  TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_facts_session ON user_facts(session_id);
CREATE INDEX IF NOT EXISTS idx_facts_embedding ON user_facts USING ivfflat (embedding vector_cosine_ops)
    WITH (lists = 10);
"""


class LongTermMemory:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._pool = None
        self._fallback_facts: dict[str, list] = {}
        self._fallback_profiles: dict[str, dict] = {}

    async def connect(self):
        try:
            import asyncpg
            self._pool = await asyncpg.create_pool(
                self.settings.database_url, min_size=1, max_size=5
            )
            # Initialize schema
            async with self._pool.acquire() as conn:
                await conn.execute(SCHEMA)
            log.info("postgres_connected")
        except Exception as e:
            log.warning("postgres_unavailable", error=str(e), fallback="in-memory")
            self._pool = None

    async def close(self):
        if self._pool:
            await self._pool.close()

    async def save_fact(self, session_id: str, fact: str):
        """Save a fact about the user."""
        if self._pool:
            try:
                embedding = await self._embed(fact)
                async with self._pool.acquire() as conn:
                    await conn.execute(
                        "INSERT INTO user_facts (session_id, fact, embedding) VALUES ($1, $2, $3)",
                        session_id, fact, embedding,
                    )
            except Exception as e:
                log.error("save_fact_error", error=str(e))
        else:
            self._fallback_facts.setdefault(session_id, []).append(fact)

    async def semantic_search(self, query: str, limit: int = 5) -> list[str]:
        """Find memories semantically similar to the query."""
        if self._pool:
            try:
                embedding = await self._embed(query)
                async with self._pool.acquire() as conn:
                    rows = await conn.fetch(
                        """
                        SELECT fact FROM user_facts
                        WHERE embedding IS NOT NULL
                        ORDER BY embedding <=> $1
                        LIMIT $2
                        """,
                        embedding, limit,
                    )
                return [row["fact"] for row in rows]
            except Exception as e:
                log.error("semantic_search_error", error=str(e))
                return []
        else:
            # Simple keyword fallback
            all_facts = [f for facts in self._fallback_facts.values() for f in facts]
            query_words = set(query.lower().split())
            scored = []
            for fact in all_facts:
                fact_words = set(fact.lower().split())
                score = len(query_words & fact_words)
                if score > 0:
                    scored.append((score, fact))
            scored.sort(reverse=True)
            return [f for _, f in scored[:limit]]

    async def get_profile(self, session_id: str) -> dict:
        """Get user profile/preferences."""
        if self._pool:
            try:
                async with self._pool.acquire() as conn:
                    row = await conn.fetchrow(
                        "SELECT profile FROM user_profiles WHERE session_id = $1",
                        session_id,
                    )
                    return dict(row["profile"]) if row else {}
            except Exception as e:
                log.error("get_profile_error", error=str(e))
                return {}
        return self._fallback_profiles.get(session_id, {})

    async def update_profile(self, session_id: str, updates: dict):
        """Update user profile fields."""
        if self._pool:
            try:
                async with self._pool.acquire() as conn:
                    await conn.execute(
                        """
                        INSERT INTO user_profiles (session_id, profile, updated_at)
                        VALUES ($1, $2, NOW())
                        ON CONFLICT (session_id)
                        DO UPDATE SET profile = user_profiles.profile || $2, updated_at = NOW()
                        """,
                        session_id, json.dumps(updates),
                    )
            except Exception as e:
                log.error("update_profile_error", error=str(e))
        else:
            profile = self._fallback_profiles.get(session_id, {})
            profile.update(updates)
            self._fallback_profiles[session_id] = profile

    async def _embed(self, text: str) -> list[float] | None:
        """Generate embedding for a text string."""
        try:
            import google.generativeai as genai
            from config import Settings
            s = self.settings
            if s.gemini_api_key:
                genai.configure(api_key=s.gemini_api_key)
                result = genai.embed_content(
                    model="models/text-embedding-004",
                    content=text,
                )
                return result["embedding"]
        except Exception as e:
            log.warning("embed_error", error=str(e))
        return None
