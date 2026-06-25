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
  apiKey: localStorage.getItem('maahir_api_key') || '',
  model: localStorage.getItem('maahir_model') || 'claude-3-5-sonnet-latest',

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

  setApiKey(key) {
    this.apiKey = key.trim();
    localStorage.setItem('maahir_api_key', this.apiKey);
  },

  setModel(modelName) {
    this.model = modelName.trim();
    localStorage.setItem('maahir_model', this.model);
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
