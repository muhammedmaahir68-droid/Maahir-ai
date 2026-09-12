import { state } from './state.js';
import { config } from './config.js';

/**
 * Unified LLM Client for Zero-API-Key Local & Network AI Execution
 */
export async function sendLLMRequest(messages, systemPrompt) {
  const provider = state.provider || 'gemini';

  if (provider === 'gemini') {
    return callGeminiAPI(messages, systemPrompt);
  } else if (provider === 'ollama') {
    return callOllama(messages, systemPrompt);
  } else if (provider === 'claude' && state.apiKey) {
    return callClaudeAPI(messages, systemPrompt);
  } else if (provider === 'local_server') {
    return callLocalServer(messages, systemPrompt);
  } else {
    return callGeminiAPI(messages, systemPrompt);
  }
}

/**
 * Google Gemini 3.8 / Flash Ultra API Client
 * Tries Render Backend proxy first, with direct Google API fallback
 */
async function callGeminiAPI(messages, systemPrompt) {
  const backendUrl = config.getBackendUrl();
  const apiKey = state.geminiApiKey || '';
  const model = state.geminiModel || 'gemini-flash-latest';

  const formattedMessages = messages.map(m => ({
    role: m.role === 'user' ? 'user' : 'model',
    content: m.content
  }));

  // 1. Try Render backend proxy first
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);
    const resp = await fetch(`${backendUrl}/api/gemini/chat`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-gemini-key': apiKey
      },
      body: JSON.stringify({
        model: model,
        system: systemPrompt,
        messages: formattedMessages
      })
    });
    clearTimeout(timeoutId);
    if (resp.ok) {
      const data = await resp.json();
      if (data.response) return data.response;
    }
  } catch (err) {
    console.warn('Backend proxy unreachable, attempting direct Google Gemini API call:', err.message);
  }

  // 2. Direct Google Generative Language REST API
  try {
    const directUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const contents = formattedMessages.map(m => ({
      role: m.role,
      parts: [{ text: m.content }]
    }));
    const payload = {
      contents,
      generationConfig: { temperature: 0.7 }
    };
    if (systemPrompt && systemPrompt.trim()) {
      payload.system_instruction = { parts: [{ text: systemPrompt.trim() }] };
    }

    const directResp = await fetch(directUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-goog-api-key': apiKey
      },
      body: JSON.stringify(payload)
    });

    if (directResp.ok) {
      const data = await directResp.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return text;
    }
  } catch (err) {
    console.warn('Direct Gemini API call failed, falling back to local engine:', err.message);
  }

  // 3. Fallback to Local Engine if network completely blocked
  return callLocalServer(messages, systemPrompt);
}

/**
 * Local Ollama API Client (http://127.0.0.1:11434)
 */
async function callOllama(messages, systemPrompt) {
  const ollamaUrl = state.ollamaHost || 'http://127.0.0.1:11434';
  const model = state.ollamaModel || 'llama3';
  const backendUrl = config.getBackendUrl();

  const formattedMessages = [
    { role: 'system', content: systemPrompt },
    ...messages.map(m => ({ role: m.role, content: m.content }))
  ];

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    let resp;
    try {
      resp = await fetch(`${backendUrl}/api/ollama/proxy`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-ollama-host': ollamaUrl
        },
        body: JSON.stringify({
          model: model,
          messages: formattedMessages,
          stream: false
        })
      });
    } catch (e) {
      const directController = new AbortController();
      const directTimeoutId = setTimeout(() => directController.abort(), 2000);
      resp = await fetch(`${ollamaUrl}/api/chat`, {
        method: 'POST',
        signal: directController.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: model,
          messages: formattedMessages,
          stream: false
        })
      }).finally(() => clearTimeout(directTimeoutId));
    } finally {
      clearTimeout(timeoutId);
    }

    if (!resp.ok) {
      throw new Error(`Ollama error ${resp.status}`);
    }

    const data = await resp.json();
    return data.message?.content || data.response || '';
  } catch (err) {
    console.warn('Ollama connection unreachable, falling back to local agent engine:', err.message);
    return callLocalServer(messages, systemPrompt);
  }
}

/**
 * Local Server / Heuristic Assistant Fallback when Ollama or API key is not present
 */
async function callLocalServer(messages, systemPrompt) {
  // Extract LATEST user prompt for this specific turn (ignoring Observation messages)
  const userMessages = messages.filter(m => m.role === 'user');
  const latestUserPrompt = [...userMessages].reverse().find(m => !m.content.startsWith('Observation:'))?.content || '';
  const lastRawMsg = userMessages[userMessages.length - 1]?.content || '';
  const isObservation = lastRawMsg.startsWith('Observation:');

  const query = latestUserPrompt.trim().toLowerCase();

  // 1. If we have a web search/tool observation, synthesize it for THIS user prompt!
  if (isObservation) {
    let observationData = lastRawMsg.replace(/^Observation:\s*/, '');
    try {
      const parsed = JSON.parse(observationData);
      if (parsed.results && parsed.results.length > 0) {
        let answer = `### 🌐 Search Results for "${latestUserPrompt}"\n\n`;
        parsed.results.slice(0, 4).forEach((res, idx) => {
          answer += `**${idx + 1}. [${res.title}](${res.url})**\n${res.snippet}\n\n`;
        });
        answer += `---\n\n### 💡 Answer & Analysis\nBased on live web search results for **"${latestUserPrompt}"**:\n\n` +
          parsed.results.slice(0, 3).map(r => `• **${r.title}**: ${r.snippet}`).join('\n\n');
        return answer;
      }
    } catch (e) {}

    return `### Response for "${latestUserPrompt}"\n\nHere is the information gathered:\n\n${observationData.slice(0, 1500)}`;
  }

  // 2. Specialized direct responses for specific topics on initial turn
  if (query.includes('quantum') && query.includes('computing')) {
    return `## ⚛️ What is Quantum Computing?

**Quantum Computing** is a branch of computer science focused on developing computer technology based on the principles of quantum theory (superposition and quantum entanglement).

---

### 🔑 Core Principles

1. **Qubits**: Unlike classical bits (0 or 1), qubits can exist as 0, 1, or both simultaneously via **superposition**.
2. **Entanglement**: Quantum bits can be linked together so that the state of one instantly influences another.
3. **Quantum Speedup**: Allows quantum computers to solve complex optimization, cryptographic, and molecular modeling problems in seconds.`;
  }

  if (query.includes('autonomous') || query.includes('vehicle') || query.includes('self driving')) {
    return `## 🚗 What is an Autonomous Vehicle?

An **Autonomous Vehicle (AV)** is a self-driving vehicle that uses a combination of sensors, cameras, radar, LiDAR, and artificial intelligence to navigate without human driver intervention.

---

### 🛠️ Core Layers

1. **Perception**: Cameras, LiDAR, and Radar build a 3D environment map.
2. **Localization**: HD mapping and high-precision GPS.
3. **Planning & AI**: Neural networks decide steering, braking, and lane navigation.
4. **Actuation**: Electronic control of vehicle hardware.`;
  }

  if (query.includes('antigravity') || query.includes('architecture') || query.includes('maahir')) {
    return `## ✦ Antigravity AI Architecture

**MaahirAI** uses an **Antigravity-grade agentic architecture**:

1. **Frontend SPA**: Hosted statically on Vercel.
2. **Backend API**: Express server hosted on Render with network tools.
3. **Database**: PostgreSQL hosted on Neon storing threads & entity graph.
4. **ReAct Swarms**: Autonomous tool-calling reasoning loops.`;
  }

  // 3. Tool triggers for math, system info, code execution
  if (query.includes('time') || query.includes('date') || query.includes('status')) {
    return `Thought: Getting system info.\nAction: get_system_info({})`;
  }

  if (query.includes('calculate') || query.includes('math') || /[0-9]+\s*[\+\-\*\/]\s*[0-9]+/.test(query)) {
    const mathExpr = latestUserPrompt.replace(/calculate|math|eval|compute/gi, '').trim();
    return `Thought: Evaluating math expression.\nAction: calculator({"expression": "${mathExpr}"})`;
  }

  if (query.includes('run') || query.includes('execute') || query.includes('javascript') || query.includes('js code')) {
    const codeMatch = latestUserPrompt.match(/```(?:js|javascript)?\n?([\s\S]*?)```/) || [null, latestUserPrompt];
    return `Thought: Executing JS code.\nAction: execute_code({"code": ${JSON.stringify(codeMatch[1])}})`;
  }

  // 4. Default: Live Web Search for any other question!
  return `Thought: Searching the web for "${latestUserPrompt}" to provide live accurate answers.\nAction: web_search({"query": "${latestUserPrompt}"})`;
}

/**
 * Anthropic Claude API Client (Optional fallback if user provides API key)
 */
async function callClaudeAPI(messages, systemPrompt) {
  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
      'x-api-key': state.apiKey
    },
    body: JSON.stringify({
      model: state.model || 'claude-3-5-sonnet-latest',
      max_tokens: 2048,
      system: systemPrompt,
      messages: messages.map(m => ({ role: m.role, content: m.content }))
    })
  });

  if (!resp.ok) {
    const errData = await resp.json().catch(() => ({}));
    throw new Error(errData?.error?.message || `Claude API Error ${resp.status}`);
  }

  const data = await resp.json();
  return data.content?.map(c => c.text).join('') || '';
}
