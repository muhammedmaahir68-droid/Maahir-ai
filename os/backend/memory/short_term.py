"""
Short-Term Memory — Redis-based conversation buffer.

Stores the last N messages per session.
Automatically expires after 24 hours.
"""

import json
from typing import Optional
import structlog

from config import Settings

log = structlog.get_logger()

SESSION_TTL = 86400  # 24 hours in seconds


class ShortTermMemory:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._redis = None

    async def connect(self):
        try:
            import redis.asyncio as aioredis
            self._redis = aioredis.from_url(
                self.settings.redis_url,
                encoding="utf-8",
                decode_responses=True,
            )
            await self._redis.ping()
            log.info("redis_connected")
        except Exception as e:
            log.warning("redis_unavailable", error=str(e), fallback="in-memory")
            self._redis = None
            self._fallback: dict[str, list] = {}

    async def close(self):
        if self._redis:
            await self._redis.aclose()

    async def get_messages(self, session_id: str) -> list[dict]:
        key = f"session:{session_id}:messages"
        try:
            if self._redis:
                raw = await self._redis.lrange(key, -self.settings.short_term_window, -1)
                return [json.loads(m) for m in raw]
            else:
                msgs = self._fallback.get(session_id, [])
                return msgs[-self.settings.short_term_window:]
        except Exception as e:
            log.error("short_term_get_error", error=str(e))
            return []

    async def add_messages(self, session_id: str, messages: list[dict]):
        key = f"session:{session_id}:messages"
        try:
            if self._redis:
                pipeline = self._redis.pipeline()
                for msg in messages:
                    pipeline.rpush(key, json.dumps(msg))
                pipeline.expire(key, SESSION_TTL)
                # Trim to window size
                pipeline.ltrim(key, -self.settings.short_term_window * 2, -1)
                await pipeline.execute()
            else:
                if session_id not in self._fallback:
                    self._fallback[session_id] = []
                self._fallback[session_id].extend(messages)
                # Trim
                self._fallback[session_id] = self._fallback[session_id][-self.settings.short_term_window * 2:]
        except Exception as e:
            log.error("short_term_add_error", error=str(e))

    async def clear(self, session_id: str):
        key = f"session:{session_id}:messages"
        if self._redis:
            await self._redis.delete(key)
        elif session_id in self._fallback:
            del self._fallback[session_id]
