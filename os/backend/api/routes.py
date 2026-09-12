"""API Routes — REST endpoints for chat, memory, and tools."""

import uuid
from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel
import structlog

log = structlog.get_logger()

# ── Chat Router ───────────────────────────────────────────────────────────────
chat_router = APIRouter()


class ChatRequest(BaseModel):
    message: str
    conversation_id: str = ""
    session_id: str = ""


@chat_router.post("/")
async def chat(req: Request, body: ChatRequest):
    """
    REST endpoint for single-turn chat (non-streaming).
    For streaming, use the WebSocket endpoint at /ws/{session_id}.
    """
    from agent.orchestrator import AgentOrchestrator
    from config import Settings

    settings = Settings()
    memory = req.app.state.memory
    session_id = body.session_id or str(uuid.uuid4())
    conversation_id = body.conversation_id or str(uuid.uuid4())

    collected_events = []

    async def collect_event(event: dict):
        collected_events.append(event)

    orchestrator = AgentOrchestrator(
        settings=settings,
        memory=memory,
        stream_callback=collect_event,
    )

    result = await orchestrator.run(
        user_message=body.message,
        conversation_id=conversation_id,
        session_id=session_id,
    )

    return {
        "response": result,
        "conversation_id": conversation_id,
        "session_id": session_id,
        "events": collected_events,
    }


@chat_router.delete("/conversations/{conversation_id}")
async def clear_conversation(req: Request, conversation_id: str):
    memory = req.app.state.memory
    await memory.short_term.clear(conversation_id)
    return {"cleared": True}


# ── Memory Router ─────────────────────────────────────────────────────────────
memory_router = APIRouter()


@memory_router.get("/{session_id}")
async def get_memory(req: Request, session_id: str):
    memory = req.app.state.memory
    profile = await memory.get_user_profile(session_id)
    short_term = await memory.get_short_term(session_id)
    return {
        "session_id": session_id,
        "profile": profile,
        "recent_messages": len(short_term),
    }


@memory_router.get("/{session_id}/facts")
async def search_facts(req: Request, session_id: str, q: str = ""):
    memory = req.app.state.memory
    facts = await memory.search_long_term(q or session_id, limit=20)
    return {"facts": facts}


# ── Tools Router ──────────────────────────────────────────────────────────────
tools_router = APIRouter()


@tools_router.get("/")
async def list_tools(req: Request):
    """List all available tools with their schemas."""
    from tools.registry import ToolRegistry
    from config import Settings
    registry = ToolRegistry(Settings())
    return {"tools": registry.get_tool_schemas()}
