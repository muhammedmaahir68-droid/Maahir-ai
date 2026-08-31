import { config } from './config.js';

export const TOOLS = [
  {
    name: 'web_search',
    description: 'Searches the web for real-time information, recent news, documentation, or articles.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'The search query to look up on the internet.' }
      },
      required: ['query']
    }
  },
  {
    name: 'read_url',
    description: 'Fetches and extracts clean readable text content from a web URL.',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'The full URL (e.g. https://example.com) to read content from.' }
      },
      required: ['url']
    }
  },
  {
    name: 'execute_code',
    description: 'Executes JavaScript code in a client-side sandbox and returns console output / result.',
    parameters: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'The JavaScript code snippet to run.' }
      },
      required: ['code']
    }
  },
  {
    name: 'get_system_info',
    description: 'Returns the current local date, time, timezone, system status, and network info.',
    parameters: {
      type: 'object',
      properties: {}
    }
  },
  {
    name: 'calculator',
    description: 'Evaluates mathematical expressions safely (e.g. "2 ** 10 + Math.sqrt(144)").',
    parameters: {
      type: 'object',
      properties: {
        expression: { type: 'string', description: 'The mathematical expression to evaluate.' }
      },
      required: ['expression']
    }
  }
];

export const toolExecutors = {
  async web_search({ query }) {
    if (!query) return { error: 'Search query is required.' };
    
    const backendUrl = config.getBackendUrl();
    try {
      const resp = await fetch(`${backendUrl}/api/search?q=${encodeURIComponent(query)}`);
      if (resp.ok) {
        const data = await resp.json();
        return { query: data.query, count: data.count, results: data.results };
      }
    } catch (e) {}

    // Fallback Wikipedia search
    try {
      const wikiResp = await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*`);
      if (wikiResp.ok) {
        const wikiData = await wikiResp.json();
        const results = (wikiData.query?.search || []).slice(0, 5).map(item => ({
          title: item.title,
          snippet: item.snippet.replace(/<[^>]+>/g, ''),
          url: `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`
        }));
        return { query, count: results.length, results };
      }
    } catch (err) {
      return { error: 'Failed to perform web search: ' + err.message };
    }

    return { error: 'Web search unavailable. Ensure backend API is active.' };
  },

  async read_url({ url }) {
    if (!url) return { error: 'URL is required.' };
    const backendUrl = config.getBackendUrl();
    try {
      const resp = await fetch(`${backendUrl}/api/fetch?url=${encodeURIComponent(url)}`);
      if (resp.ok) {
        const data = await resp.json();
        return { url: data.url, statusCode: data.statusCode, content: data.content };
      }
    } catch (e) {}

    try {
      const resp = await fetch(url);
      const text = await resp.text();
      const clean = text.replace(/<script[\s\S]*?<\/script>/gi, '')
                        .replace(/<style[\s\S]*?<\/style>/gi, '')
                        .replace(/<[^>]+>/g, ' ')
                        .replace(/\s+/g, ' ')
                        .slice(0, 5000);
      return { url, content: clean };
    } catch (err) {
      return { error: `Failed to read URL (${url}): CORS blocked.` };
    }
  },

  async execute_code({ code }) {
    if (!code) return { error: 'Code parameter is required.' };
    let logs = [];
    const customConsole = {
      log: (...args) => logs.push(args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ')),
      error: (...args) => logs.push('[ERROR] ' + args.map(a => String(a)).join(' ')),
      warn: (...args) => logs.push('[WARN] ' + args.map(a => String(a)).join(' '))
    };

    try {
      const runFn = new Function('console', `'use strict'; ${code}`);
      const result = runFn(customConsole);
      return { success: true, result: result !== undefined ? String(result) : undefined, stdout: logs.join('\n') || '(No output)' };
    } catch (err) {
      return { success: false, error: err.name + ': ' + err.message, stdout: logs.join('\n') };
    }
  },

  async get_system_info() {
    const now = new Date();
    return {
      localTime: now.toLocaleTimeString(),
      localDate: now.toLocaleDateString(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      timestamp: now.toISOString(),
      onlineStatus: navigator.onLine ? 'Online' : 'Offline',
      userAgent: navigator.userAgent
    };
  },

  async calculator({ expression }) {
    if (!expression) return { error: 'Expression is required.' };
    try {
      const sanitized = expression.replace(/[^0-9+\-*/%.()Math\s,a-z]/gi, '');
      const evalFn = new Function(`'use strict'; return (${sanitized});`);
      return { expression, result: evalFn() };
    } catch (err) {
      return { error: 'Invalid math expression: ' + err.message };
    }
  }
};

export function getToolsPrompt(enabledToolNames = ['web_search', 'read_url', 'execute_code', 'get_system_info', 'calculator']) {
  const activeTools = TOOLS.filter(t => enabledToolNames.includes(t.name));
  if (activeTools.length === 0) return '';

  return `
---
## AGENTIC TOOL USE INSTRUCTIONS
You are an autonomous AI Agent with access to the following real-time tools:

${activeTools.map(t => `- **${t.name}**: ${t.description}\n  Parameters: ${JSON.stringify(t.parameters)}`).join('\n\n')}

To use a tool, format your thought and tool call as follows:

Thought: [Explain your reasoning about what to do next]
Action: tool_name({"param1": "value1"})

After a tool call, wait for the Observation from the system before finalizing your response.
If no further tools are needed, provide your final response to the user directly.
---`;
}
