"""
Configuration — Pydantic Settings
Reads from .env file with sane defaults.
"""

from typing import List, Any
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # ── Server ──────────────────────────────
    port: int = 8000
    debug: bool = False
    allowed_origins: str = "http://localhost:3000,http://localhost:3001"

    @field_validator("allowed_origins", mode="before")
    @classmethod
    def parse_origins(cls, v: Any) -> str:
        """Accept either a JSON list or comma-separated string from .env"""
        if isinstance(v, list):
            return ",".join(v)
        return str(v)

    def get_allowed_origins(self) -> List[str]:
        """Return origins as a list (used by FastAPI CORS middleware)"""
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]

    # ── Database ────────────────────────────
    database_url: str = "postgresql://postgres:postgres@localhost:5432/maahir_ai"
    redis_url: str = "redis://localhost:6379"

    # ── LLM Providers ───────────────────────
    # Set the one(s) you have access to
    default_provider: str = "gemini"           # gemini | ollama | openai | anthropic | groq
    gemini_api_key: str = ""
    openai_api_key: str = ""
    anthropic_api_key: str = ""
    groq_api_key: str = ""
    ollama_base_url: str = "http://localhost:11434"

    # Model names
    default_model: str = "gemini-2.0-flash"   # or "llama3.3" for Ollama
    vision_model: str = "gemini-2.0-flash"
    embedding_model: str = "models/text-embedding-004"

    # ── Agent Settings ───────────────────────
    agent_max_steps: int = 15          # Max tool calls before stopping
    agent_max_retries: int = 3         # Retry failed steps
    agent_temperature: float = 0.7
    agent_timeout_seconds: int = 120

    # ── Memory ───────────────────────────────
    short_term_window: int = 20        # Last N messages in Redis
    long_term_enabled: bool = True
    vector_store: str = "pgvector"     # pgvector | qdrant

    # ── RAG ──────────────────────────────────
    rag_chunk_size: int = 512
    rag_chunk_overlap: int = 64
    rag_top_k: int = 5

    # ── Security ─────────────────────────────
    sandbox_enabled: bool = True       # Docker sandbox for code execution
    secret_key: str = "change-me-in-production"

    # ── Tool Providers ───────────────────────
    serpapi_key: str = ""              # For web search (optional)
    # Without serpapi_key, falls back to DuckDuckGo (free)
