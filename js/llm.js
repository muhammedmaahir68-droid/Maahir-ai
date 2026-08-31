import { state } from './state.js';
import { config } from './config.js';

/**
 * Unified LLM Client for Zero-API-Key Local & Network AI Execution
 */
export async function sendLLMRequest(messages, systemPrompt) {
  const provider = state.provider || 'ollama';

  if (provider === 'ollama') {
    return callOllama(messages, systemPrompt);
  } else if (provider === 'claude' && state.apiKey) {
    return callClaudeAPI(messages, systemPrompt);
  } else if (provider === 'local_server') {
    return callLocalServer(messages, systemPrompt);
  } else {
    return callOllama(messages, systemPrompt);
  }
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
  const lastUserMsg = messages.filter(m => m.role === 'user').pop()?.content || '';
  const query = lastUserMsg.trim().toLowerCase();

  if (query.includes('search') || query.includes('news') || query.includes('what is') || query.includes('latest') || query.includes('who is')) {
    const searchTerms = lastUserMsg.replace(/please|search|the|web|for|find/gi, '').trim();
    return `Thought: The user is asking for real-time information. I will use the web_search tool to find relevant information on "${searchTerms}".\nAction: web_search({"query": "${searchTerms}"})`;
  }

  if (query.includes('time') || query.includes('date') || query.includes('status')) {
    return `Thought: The user is asking for current system time or environment information.\nAction: get_system_info({})`;
  }

  if (query.includes('calculate') || query.includes('math') || /[0-9]+\s*[\+\-\*\/]\s*[0-9]+/.test(query)) {
    const mathExpr = lastUserMsg.replace(/calculate|math|eval|compute/gi, '').trim();
    return `Thought: The user wants to evaluate a mathematical calculation.\nAction: calculator({"expression": "${mathExpr}"})`;
  }

  if (query.includes('run') || query.includes('execute') || query.includes('javascript') || query.includes('js code')) {
    const codeMatch = lastUserMsg.match(/```(?:js|javascript)?\n?([\s\S]*?)```/) || [null, lastUserMsg];
    return `Thought: The user wants to execute JavaScript code.\nAction: execute_code({"code": ${JSON.stringify(codeMatch[1])}})`;
  }

  if (query.includes('read') || query.includes('http') || query.includes('url')) {
    const urlMatch = lastUserMsg.match(/https?:\/\/[^\s]+/);
    if (urlMatch) {
      return `Thought: The user provided a URL to inspect.\nAction: read_url({"url": "${urlMatch[0]}"})`;
    }
  }

  return `I am MaahirAI operating in local agentic mode. How can I assist you with web searches, code executions, or system tasks today?`;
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
