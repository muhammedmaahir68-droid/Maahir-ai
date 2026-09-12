# Maahir AI OS 🧠⚡
### Astra-like Agentic AI — Level 4 → Level 10

> **Upgraded from:** Simple chat interface → Full autonomous agent OS

---

## Architecture

```
USER (Next.js)
     │  WebSocket / REST
     ▼
FastAPI Backend ──────────────────────────────────────
     │
     ▼
Agent Orchestrator
  ├── Planner         (task graph from user intent)
  ├── Executor        (ReAct loop: Reason→Act→Observe)
  ├── Evaluator       (quality check + self-correction)
  └── Memory Manager
        ├── Short-term  (Redis)
        ├── Long-term   (PostgreSQL)
        └── Vector      (pgvector semantic search)
     │
     ▼
Tool System (MCP-ready)
  ├── web_search        DuckDuckGo / SerpAPI
  ├── execute_python    Docker sandbox / subprocess
  ├── execute_terminal  Workspace-sandboxed shell
  ├── browser_action    Playwright automation
  ├── read_file         Sandboxed workspace FS
  ├── write_file        Sandboxed workspace FS
  └── git_operation     Clone / commit / diff
     │
     ▼
LLM Router (multi-provider, auto-fallback)
  ├── Gemini 2.0 Flash  (default - fastest)
  ├── Ollama            (local - privacy)
  ├── OpenAI GPT-4o     (optional)
  ├── Groq Llama 3.3    (free + fast)
  └── Anthropic Claude  (optional)
```

---

## Quick Start

### Prerequisites
- Python 3.12+
- Node.js 20+
- Docker Desktop (for databases)

### 1. Start Databases
```bash
docker compose up postgres redis -d
```

### 2. Backend Setup
```bash
cd backend
cp .env.example .env
# Edit .env and add your API key (Gemini is free tier → get at ai.google.dev)

python -m venv venv
# Windows:
venv\Scripts\activate
# Mac/Linux:
source venv/bin/activate

pip install -r requirements.txt
python main.py
```

Backend runs at: http://localhost:8000
WebSocket at: ws://localhost:8000/ws/{session_id}

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```

Frontend runs at: http://localhost:3000

---

## What Your Agent Can Do

| Capability | Example prompt |
|---|---|
| 🌐 Web Search | `"Search for latest Python 3.13 features and summarize"` |
| 🐍 Code Execution | `"Write and run a Python script that generates prime numbers up to 100"` |
| 💻 Terminal | `"Run npm init in a new directory called my-project"` |
| 🌍 Browser | `"Open github.com and extract the trending repositories today"` |
| 📁 Files | `"Create a file called hello.py with a hello world program"` |
| 🔀 Git | `"Clone https://github.com/user/repo and show me the file structure"` |
| 🧠 Memory | `"What do you remember about me?"` |
| 📋 Planning | `"Build a Django REST API for a todo app and run tests"` |

---

## Environment Variables (backend/.env)

| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | ✅ (or any other) | Get free at ai.google.dev |
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `REDIS_URL` | ❌ | Falls back to in-memory |
| `OLLAMA_BASE_URL` | ❌ | For local model serving |
| `OPENAI_API_KEY` | ❌ | OpenAI alternative |
| `GROQ_API_KEY` | ❌ | Free Llama 3.3 inference |

---

## LLM Provider Priority

1. `DEFAULT_PROVIDER` in `.env` (default: `gemini`)
2. Auto-fallback to next available provider if primary fails

**Recommended for free use:** Gemini 2.0 Flash (free tier) + Groq (free Llama 3.3)
**Recommended for local privacy:** Ollama with `qwen2.5:14b` or `llama3.3`

---

## Project Structure

```
maahir-ai-os/
├── backend/
│   ├── main.py              # FastAPI app + WebSocket endpoint
│   ├── config.py            # Settings from .env
│   ├── agent/
│   │   ├── orchestrator.py  # Main agent loop coordinator
│   │   ├── planner.py       # Task graph creation
│   │   ├── executor.py      # ReAct tool execution loop
│   │   └── evaluator.py     # Response quality checker
│   ├── tools/
│   │   ├── web_search.py    # DuckDuckGo / SerpAPI
│   │   ├── code_executor.py # Python sandbox
│   │   ├── terminal.py      # Shell execution
│   │   ├── browser.py       # Playwright automation
│   │   ├── file_ops.py      # Read/write/list files
│   │   ├── git_tools.py     # Git operations
│   │   └── registry.py      # Tool registration
│   ├── memory/
│   │   ├── manager.py       # Unified memory interface
│   │   ├── short_term.py    # Redis conversation buffer
│   │   └── long_term.py     # PostgreSQL + pgvector
│   ├── models/
│   │   └── router.py        # Multi-provider LLM router
│   └── requirements.txt
├── frontend/
│   ├── app/                 # Next.js 15 app router
│   ├── components/
│   │   ├── ChatInterface.tsx  # Main chat UI + streaming
│   │   ├── AgentPanel.tsx     # Live agent activity display
│   │   └── MemoryViewer.tsx   # Long-term memory inspector
│   ├── hooks/
│   │   └── useAgentChat.ts    # WebSocket + event handling
│   └── types/index.ts
├── docker/
│   ├── Dockerfile.backend
│   └── Dockerfile.frontend
└── docker-compose.yml       # Full stack one-command setup
```

---

## Next Steps (Phases 2-8)

| Phase | Feature | Timeline |
|---|---|---|
| **Phase 2** | RAG Engine — upload PDFs, index docs, semantic search | Week 2 |
| **Phase 3** | Voice I/O — Whisper ASR + TTS | Week 3 |
| **Phase 4** | MCP servers — GitHub, Database, custom tools | Week 4 |
| **Phase 5** | Multi-agent — Manager + Coder + Researcher agents | Week 5 |
| **Phase 6** | vLLM local serving — Qwen/Llama on GPU | Week 6 |
| **Phase 7** | Career AI modules — learning, interview, projects | Week 7 |
| **Phase 8** | Deploy to AWS — ECS + RDS + ElastiCache | Week 8 |
