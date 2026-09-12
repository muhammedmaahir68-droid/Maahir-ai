"""
Model Router — Routes requests to the right LLM provider.

Supports: Gemini, Ollama (local), OpenAI, Anthropic, Groq
Automatically falls back if primary provider fails.

Usage:
    router = ModelRouter(settings)
    text = await router.complete(system="...", messages=[...])
    text = await router.complete(..., prefer_fast=True)  # Use cheap model for eval
"""

import os
import ssl
import asyncio

# Windows SSL fix — point to certifi's CA bundle
os.environ.setdefault("SSL_CERT_FILE", "")
try:
    import certifi
    os.environ["SSL_CERT_FILE"] = certifi.where()
    os.environ["REQUESTS_CA_BUNDLE"] = certifi.where()
except ImportError:
    pass

from typing import Callable, Awaitable, Optional
import structlog

from config import Settings

log = structlog.get_logger()


class ModelRouter:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._clients: dict = {}

    async def complete(
        self,
        system: str,
        messages: list[dict],
        temperature: float = None,
        stream_callback: Optional[Callable[[str], Awaitable[None]]] = None,
        prefer_fast: bool = False,
    ) -> str:
        """
        Route the completion request to the configured provider.
        Falls back to next available provider on error.
        """
        temp = temperature if temperature is not None else self.settings.agent_temperature
        provider = self.settings.default_provider

        providers_to_try = [provider]
        if self.settings.openai_api_key and provider != "openai":
            providers_to_try.append("openai")
        if self.settings.groq_api_key and provider != "groq":
            providers_to_try.append("groq")
        if self.settings.anthropic_api_key and provider != "anthropic":
            providers_to_try.append("anthropic")

        for p in providers_to_try:
            try:
                return await self._call_provider(
                    p, system, messages, temp, stream_callback, prefer_fast
                )
            except Exception as e:
                log.warning("provider_failed", provider=p, error=str(e)[:100])
                continue

        raise RuntimeError("All LLM providers failed")

    async def _call_provider(
        self,
        provider: str,
        system: str,
        messages: list[dict],
        temperature: float,
        stream_callback,
        prefer_fast: bool,
    ) -> str:
        if provider == "gemini":
            return await self._gemini(system, messages, temperature, stream_callback, prefer_fast)
        elif provider == "ollama":
            return await self._ollama(system, messages, temperature, stream_callback)
        elif provider == "openai":
            return await self._openai(system, messages, temperature, stream_callback, prefer_fast)
        elif provider == "groq":
            return await self._groq(system, messages, temperature, stream_callback)
        elif provider == "anthropic":
            return await self._anthropic(system, messages, temperature, stream_callback)
        else:
            raise ValueError(f"Unknown provider: {provider}")

    # ── Gemini (REST with X-goog-api-key header) ─────────────────────────────
    async def _gemini(self, system, messages, temperature, stream_callback, prefer_fast):
        import urllib.request, json, ssl

        model_name = self.settings.default_model or "gemini-flash-latest"
        api_key = self.settings.gemini_api_key
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"

        # Build contents
        contents = []
        for msg in messages:
            role = "user" if msg["role"] == "user" else "model"
            contents.append({"role": role, "parts": [{"text": msg["content"]}]})

        body_dict = {
            "contents": contents,
            "generationConfig": {"temperature": temperature},
        }
        if system and system.strip():
            body_dict["system_instruction"] = {"parts": [{"text": system.strip()}]}

        payload = json.dumps(body_dict).encode("utf-8")
        headers = {
            "Content-Type": "application/json",
            "X-goog-api-key": api_key,
        }

        ctx = ssl._create_unverified_context()
        req = urllib.request.Request(url, data=payload, headers=headers, method="POST")

        loop = asyncio.get_event_loop()
        def _do_post():
            import time
            for attempt in range(4):
                try:
                    with urllib.request.urlopen(req, context=ctx, timeout=30) as resp:
                        return json.loads(resp.read().decode("utf-8"))
                except urllib.error.HTTPError as e:
                    if e.code in (503, 500, 429) and attempt < 3:
                        time.sleep(2.5 * (attempt + 1))
                        continue
                    raise

        data = await loop.run_in_executor(None, _do_post)
        text = data["candidates"][0]["content"]["parts"][0]["text"]

        if stream_callback:
            # Send the complete text through callback
            await stream_callback(text)

        return text

    # ── Ollama (local) ───────────────────────────────────────────────────────
    async def _ollama(self, system, messages, temperature, stream_callback):
        import httpx

        ollama_messages = [{"role": "system", "content": system}] + messages
        model = self.settings.default_model

        url = f"{self.settings.ollama_base_url}/api/chat"

        async with httpx.AsyncClient(timeout=120) as client:
            if stream_callback:
                full_text = ""
                async with client.stream("POST", url, json={
                    "model": model,
                    "messages": ollama_messages,
                    "stream": True,
                    "options": {"temperature": temperature},
                }) as response:
                    async for line in response.aiter_lines():
                        if line:
                            import json
                            data = json.loads(line)
                            token = data.get("message", {}).get("content", "")
                            full_text += token
                            if token:
                                await stream_callback(token)
                return full_text
            else:
                resp = await client.post(url, json={
                    "model": model,
                    "messages": ollama_messages,
                    "stream": False,
                    "options": {"temperature": temperature},
                })
                return resp.json()["message"]["content"]

    # ── OpenAI ───────────────────────────────────────────────────────────────
    async def _openai(self, system, messages, temperature, stream_callback, prefer_fast):
        from openai import AsyncOpenAI
        client = AsyncOpenAI(api_key=self.settings.openai_api_key)

        model = "gpt-4o-mini" if prefer_fast else "gpt-4o"
        full_messages = [{"role": "system", "content": system}] + messages

        if stream_callback:
            full_text = ""
            stream = await client.chat.completions.create(
                model=model,
                messages=full_messages,
                temperature=temperature,
                stream=True,
            )
            async for chunk in stream:
                token = chunk.choices[0].delta.content or ""
                full_text += token
                if token:
                    await stream_callback(token)
            return full_text
        else:
            resp = await client.chat.completions.create(
                model=model,
                messages=full_messages,
                temperature=temperature,
            )
            return resp.choices[0].message.content

    # ── Groq ──────────────────────────────────────────────────────────────────
    async def _groq(self, system, messages, temperature, stream_callback):
        from openai import AsyncOpenAI
        client = AsyncOpenAI(
            api_key=self.settings.groq_api_key,
            base_url="https://api.groq.com/openai/v1",
        )
        full_messages = [{"role": "system", "content": system}] + messages
        resp = await client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=full_messages,
            temperature=temperature,
        )
        return resp.choices[0].message.content

    # ── Anthropic ─────────────────────────────────────────────────────────────
    async def _anthropic(self, system, messages, temperature, stream_callback):
        import anthropic
        client = anthropic.AsyncAnthropic(api_key=self.settings.anthropic_api_key)

        resp = await client.messages.create(
            model="claude-3-5-haiku-20241022",
            max_tokens=4096,
            system=system,
            messages=messages,
        )
        return resp.content[0].text
