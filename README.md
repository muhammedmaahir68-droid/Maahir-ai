# ✦ MaahirAI — Autonomous Multi-Agent & Intelligent AI Platform

[![Live on Vercel](https://img.shields.io/badge/Frontend-Vercel-black?style=flat&logo=vercel)](https://maahir-ai.vercel.app)
[![Backend on Render](https://img.shields.io/badge/Backend-Render-46E3B7?style=flat&logo=render)](https://maahir-ai-backend.onrender.com)
[![Database](https://img.shields.io/badge/Database-Neon_PostgreSQL-00E599?style=flat&logo=postgresql)](https://neon.tech)
[![AI Engine](https://img.shields.io/badge/AI_Engine-Claude_3.5_Sonnet_|_Ollama_|_Local-8B5CF6?style=flat&logo=anthropic)](https://anthropic.com)

**MaahirAI** is a full-stack, autonomous agentic AI platform designed for real-time web intelligence, multi-agent task execution, and interactive conversation. It combines the power of **Anthropic Claude 3.5 Sonnet**, **local Ollama models**, and a **zero-API-key autonomous agent engine** with persistent cloud database storage on **Neon PostgreSQL**.

---

## 🌐 Live Deployments

- **Frontend (Vercel)**: [https://maahir-ai.vercel.app](https://maahir-ai.vercel.app)
- **Backend API (Render)**: [https://maahir-ai-backend.onrender.com](https://maahir-ai-backend.onrender.com)
- **Database**: Serverless PostgreSQL via [Neon](https://neon.tech)

---

## 🚀 Key Technologies & Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | Vanilla ES6+ Modules, HTML5, CSS3 Variables | High-performance, zero-framework, responsive dark-mode SPA hosted on **Vercel** |
| **Backend API** | Node.js, Express.js, CORS | RESTful API server deployed on **Render** handling search, scraping, proxying & DB ops |
| **Database** | PostgreSQL (`pg`), Neon Serverless Cloud | Relational persistence for conversations, message history, session analytics & memory |
| **AI Inference** | **Anthropic Claude API** (`claude-3-5-sonnet`) | High-reasoning enterprise AI completion |
| **Local Inference** | **Ollama** (`llama3`, `deepseek-r1`, `mistral`) | Zero-API-key local offline LLM execution |
| **Autonomous Engine** | Custom ReAct Loop (`js/agent.js`) | Multi-step reasoning: *Thought ➔ Action ➔ Observation ➔ Final Answer* |
| **Network Tools** | DuckDuckGo Scraper, Native HTTP/HTTPS | Live web search and URL article extraction with gzip/deflate decompression |
| **Sandbox** | Client-side JavaScript Execution Sandbox | Real-time code execution and mathematical expression evaluation |

---

## 🛠️ Features

- 🧠 **Multi-Provider AI Architecture**: Seamlessly switch between **Anthropic Claude API**, **Local Ollama**, and the **Local Agent Engine** (Zero API Key required).
- 🔄 **Autonomous ReAct Agent Loop**: Automatically decomposes complex questions, selects appropriate tools, executes them, and synthesizes human-understandable answers.
- 🔍 **Live Network Tools**:
  - `web_search`: DuckDuckGo real-time internet search without API keys.
  - `read_url`: Full-text webpage scraper with gzip decompression and HTML parsing.
  - `execute_code`: Client-side JavaScript sandbox for safe code execution and algorithm verification.
  - `calculator`: Precision mathematical evaluator.
  - `get_system_info`: Environment and system status reporting.
- 🗄️ **Persistent Cloud Storage**: Complete chat sessions, message histories, and session statistics are automatically persisted to **Neon PostgreSQL**.
- 🎭 **Specialized AI Personas**:
  - **General Assistant**: Fluent, human-friendly natural language responses.
  - **Code Expert**: Debugging, architectural reviews, and code generation.
  - **Writing Coach**: Professional drafts, email polishing, and content editing.
  - **Data & Strategy Analyst**: Metrics, financial logic, and strategic insights.
- 📊 **Real-Time Analytics**: Token estimation, message counts, and response latency tracking.

---

## 📁 Repository Architecture

```text
maahir-ai-assistant/
├── index.html               # Main frontend interface (Vercel)
├── server.js                # Express backend API server (Render)
├── db.js                    # PostgreSQL connection pool & queries (Neon)
├── schema.sql               # Database DDL schema (conversations, messages, stats)
├── package.json             # Backend dependencies & npm scripts
├── render.yaml              # Render deployment configuration
├── vercel.json              # Vercel SPA routing & headers
├── css/
│   ├── main.css             # Main stylesheet aggregator
│   ├── variables.css        # Color tokens, typography & CSS variables
│   ├── layout.css           # Header, sidebar & viewport grid layouts
│   ├── components.css       # Modals, toggles, badges & buttons
│   └── chat.css             # Chat bubbles, input box & responsive styling
└── js/
    ├── app.js               # Application bootstrap
    ├── state.js             # Global state & settings management
    ├── personas.js          # AI persona system prompts
    ├── llm.js               # Multi-provider client (Claude / Ollama / Local)
    ├── agent.js             # Autonomous ReAct agent orchestrator
    ├── tools.js             # Client & backend tool registry
    ├── config.js            # Dynamic API host resolution (Local vs Render)
    ├── api.js               # Backend API integration layer
    └── ui.js                # DOM rendering & event handling
```

---

## ⚡ Getting Started Locally

### 1. Clone the repository
```bash
git clone https://github.com/muhammedmaahir68-droid/maahir-ai-assistant.git
cd maahir-ai-assistant
```

### 2. Install dependencies
```bash
npm install
```

### 3. Setup environment variables
Create a `.env` file in the root directory:
```env
DATABASE_URL=your_postgresql_connection_string
PORT=3000
FRONTEND_URL=http://localhost:3000
```

### 4. Start the server
```bash
npm start
```
Open **`http://localhost:3000`** in your browser.

---

## 📄 License
This project is open source and available under the [MIT License](LICENSE).
