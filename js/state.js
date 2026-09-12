import { PERSONAS } from './personas.js';

export const MODES = {
  standard: { label: 'STD', suffix: '' },
  concise: { label: 'CON', suffix: ' Keep your response concise and under 150 words.' },
  expert: { label: 'EXP', suffix: ' Go deep with expert-level detail, technical specifics, and nuance.' }
};

export const state = {
  activePersona: PERSONAS[0],
  conversationHistory: [],
  messageCount: 0,
  totalTokens: 0,
  latencies: [],
  currentMode: 'standard',
  isStreaming: false,
  
  // AI Inference Provider Configuration (Defaults to Gemini 3.8 Ultra Engine)
  provider: localStorage.getItem('maahir_provider') || 'gemini',
  geminiApiKey: localStorage.getItem('maahir_gemini_api_key') || '',
  geminiModel: localStorage.getItem('maahir_gemini_model') || 'gemini-flash-latest',
  ollamaHost: localStorage.getItem('maahir_ollama_host') || 'http://127.0.0.1:11434',
  ollamaModel: localStorage.getItem('maahir_ollama_model') || 'llama3',
  apiKey: localStorage.getItem('maahir_api_key') || '',
  model: localStorage.getItem('maahir_model') || 'claude-3-5-sonnet-latest',
  
  // Agentic Tools configuration
  enabledTools: JSON.parse(localStorage.getItem('maahir_tools') || '["web_search", "read_url", "execute_code", "get_system_info", "calculator"]'),
  maxAgentSteps: parseInt(localStorage.getItem('maahir_max_steps') || '5', 10),

  setPersona(personaId) {
    const found = PERSONAS.find(p => p.id === personaId);
    if (found) {
      this.activePersona = found;
      this.conversationHistory = [];
      return found;
    }
    return null;
  },

  setMode(mode) {
    if (MODES[mode]) {
      this.currentMode = mode;
      return MODES[mode];
    }
    return null;
  },

  setProvider(provider) {
    this.provider = provider;
    localStorage.setItem('maahir_provider', provider);
  },

  setGeminiSettings(key, model) {
    if (key) {
      this.geminiApiKey = key.trim();
      localStorage.setItem('maahir_gemini_api_key', this.geminiApiKey);
    }
    if (model) {
      this.geminiModel = model.trim();
      localStorage.setItem('maahir_gemini_model', this.geminiModel);
    }
  },

  setOllamaSettings(host, model) {
    this.ollamaHost = host.trim();
    this.ollamaModel = model.trim();
    localStorage.setItem('maahir_ollama_host', this.ollamaHost);
    localStorage.setItem('maahir_ollama_model', this.ollamaModel);
  },

  setApiKey(key) {
    this.apiKey = key.trim();
    localStorage.setItem('maahir_api_key', this.apiKey);
  },

  setModel(modelName) {
    this.model = modelName.trim();
    localStorage.setItem('maahir_model', this.model);
  },

  toggleTool(toolName, enabled) {
    if (enabled && !this.enabledTools.includes(toolName)) {
      this.enabledTools.push(toolName);
    } else if (!enabled) {
      this.enabledTools = this.enabledTools.filter(t => t !== toolName);
    }
    localStorage.setItem('maahir_tools', JSON.stringify(this.enabledTools));
  },

  addMessage(role, content) {
    this.conversationHistory.push({ role, content });
    this.messageCount++;
  },

  addTokens(count) {
    this.totalTokens += count;
  },

  addLatency(ms) {
    this.latencies.push(ms);
  },

  clearHistory() {
    this.conversationHistory = [];
    this.messageCount = 0;
    this.totalTokens = 0;
    this.latencies = [];
  },

  getSystemPrompt() {
    const modeSuffix = MODES[this.currentMode]?.suffix || '';
    return this.activePersona.system + modeSuffix;
  }
};
