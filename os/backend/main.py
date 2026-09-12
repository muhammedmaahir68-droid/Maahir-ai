"""
Maahir AI OS — FastAPI Backend Entry Point
==========================================
The main application server that wires together:
  - REST API routes (chat, memory, tools, RAG)
  - WebSocket streaming (live agent output)
  - Agent Orchestrator
  - Database connections
"""

import asyncio
import json
import uuid
from contextlib import asynccontextmanager
from typing import AsyncGenerator

import structlog
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from agent.orchestrator import AgentOrchestrator
from memory.manager import MemoryManager
from api.routes import chat_router, memory_router, tools_router
from config import Settings

log = structlog.get_logger()
settings = Settings()


# ──────────────────────────────────────────────
# App Lifespan (startup / shutdown)
# ──────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator:
    log.info("🚀 Maahir AI OS starting up...")
    # Initialize memory systems
    app.state.memory = MemoryManager(settings)
    await app.state.memory.initialize()
    log.info("✅ Memory system initialized")
    yield
    # Cleanup
    await app.state.memory.close()
    log.info("👋 Maahir AI OS shut down")


# ──────────────────────────────────────────────
# FastAPI App
# ──────────────────────────────────────────────
app = FastAPI(
    title="Maahir AI OS",
    description="Astra-like Agentic AI — Plan → Execute → Observe → Correct",
    version="3.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.get_allowed_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(chat_router, prefix="/api/chat", tags=["Chat"])
app.include_router(memory_router, prefix="/api/memory", tags=["Memory"])
app.include_router(tools_router, prefix="/api/tools", tags=["Tools"])


# ──────────────────────────────────────────────
# WebSocket — Streaming Agent Responses
# ──────────────────────────────────────────────
class ConnectionManager:
    """Manages active WebSocket connections."""

    def __init__(self):
        self.active: dict[str, WebSocket] = {}

    async def connect(self, session_id: str, ws: WebSocket):
        await ws.accept()
        self.active[session_id] = ws
        log.info("ws_connect", session_id=session_id)

    def disconnect(self, session_id: str):
        self.active.pop(session_id, None)
        log.info("ws_disconnect", session_id=session_id)

    async def send(self, session_id: str, data: dict):
        ws = self.active.get(session_id)
        if ws:
            await ws.send_json(data)


ws_manager = ConnectionManager()


@app.websocket("/ws/{session_id}")
async def websocket_endpoint(websocket: WebSocket, session_id: str):
    """
    Main WebSocket endpoint.

    Message types sent TO the client:
      - {"type": "thinking",    "content": "..."}     Agent is reasoning
      - {"type": "tool_call",   "tool": "...", "args": {...}}  Tool being called
      - {"type": "tool_result", "tool": "...", "result": "..."} Tool result
      - {"type": "token",       "content": "..."}     Streaming LLM token
      - {"type": "done",        "content": "..."}     Final answer
      - {"type": "error",       "content": "..."}     Error
      - {"type": "plan",        "steps": [...]}       Task plan
    """
    await ws_manager.connect(session_id, websocket)
    memory: MemoryManager = app.state.memory

    try:
        while True:
            data = await websocket.receive_json()
            message = data.get("message", "")
            conversation_id = data.get("conversation_id", str(uuid.uuid4()))

            if not message.strip():
                continue

            # Build agent with a streaming callback
            async def stream_event(event: dict):
                await ws_manager.send(session_id, event)

            orchestrator = AgentOrchestrator(
                settings=settings,
                memory=memory,
                stream_callback=stream_event,
            )

            try:
                result = await orchestrator.run(
                    user_message=message,
                    conversation_id=conversation_id,
                    session_id=session_id,
                )
                await ws_manager.send(
                    session_id,
                    {"type": "done", "content": result, "conversation_id": conversation_id},
                )
            except Exception as e:
                log.error("agent_error", error=str(e))
                await ws_manager.send(
                    session_id,
                    {"type": "error", "content": f"Agent error: {str(e)}"},
                )

    except WebSocketDisconnect:
        ws_manager.disconnect(session_id)


# ──────────────────────────────────────────────
# Health Check
# ──────────────────────────────────────────────
@app.get("/health")
async def health():
    return {"status": "ok", "version": "3.0.0", "system": "Maahir AI OS"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
