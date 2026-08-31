import { PERSONAS } from './personas.js';
import { state, MODES } from './state.js';
import { executeAgentChat, syncConversationToDb, syncMessageToDb, syncStatsToDb, clearRemoteConversations } from './api.js';
import { config } from './config.js';

// DOM Elements
const elements = {
  personaList: document.getElementById('persona-list'),
  quickPrompts: document.getElementById('quick-prompts'),
  messages: document.getElementById('messages'),
  chatInput: document.getElementById('chat-input'),
  sendBtn: document.getElementById('send-btn'),
  charCount: document.getElementById('char-count'),
  ctxBar: document.getElementById('ctx-bar'),
  ctxPct: document.getElementById('ctx-pct'),
  statMsgs: document.getElementById('stat-msgs'),
  statTokens: document.getElementById('stat-tokens'),
  statTime: document.getElementById('stat-time'),
  statMode: document.getElementById('stat-mode'),
  personaBarAvatar: document.getElementById('persona-bar-avatar'),
  personaBarName: document.getElementById('persona-bar-name'),
  personaBarStatus: document.getElementById('persona-bar-status'),
  providerBadge: document.getElementById('provider-badge'),
  
  // Settings Modal
  settingsModal: document.getElementById('settings-modal'),
  openSettingsBtn: document.getElementById('open-settings-btn'),
  closeSettingsBtn: document.getElementById('close-settings-btn'),
  saveSettingsBtn: document.getElementById('save-settings-btn'),
  cancelSettingsBtn: document.getElementById('cancel-settings-btn'),
  providerSelect: document.getElementById('provider-select'),
  ollamaHostInput: document.getElementById('ollama-host-input'),
  ollamaModelInput: document.getElementById('ollama-model-input'),
  backendUrlInput: document.getElementById('backend-url-input'),
  apiKeyInput: document.getElementById('api-key-input'),
  togglePasswordBtn: document.getElementById('toggle-password-btn')
};

let lastAiMsgId = null;

export function initUI() {
  renderPersonas();
  renderWelcomeScreen();
  setupInput();
  setupEventListeners();
  setupToolToggles();
  updateSendBtn();
  updateStats();
  updateCtxBar();
  updateProviderBadge();
  
  // Load saved configurations into forms
  if (elements.providerSelect) elements.providerSelect.value = state.provider;
  if (elements.ollamaHostInput) elements.ollamaHostInput.value = state.ollamaHost;
  if (elements.ollamaModelInput) elements.ollamaModelInput.value = state.ollamaModel;
  if (elements.apiKeyInput) elements.apiKeyInput.value = state.apiKey;
}

function updateProviderBadge() {
  if (!elements.providerBadge) return;
  if (state.provider === 'ollama') {
    elements.providerBadge.textContent = `Ollama (${state.ollamaModel})`;
    elements.providerBadge.style.background = 'rgba(59, 130, 246, 0.2)';
    elements.providerBadge.style.color = '#60a5fa';
  } else if (state.provider === 'local_server') {
    elements.providerBadge.textContent = `Local Engine (Zero API Key)`;
    elements.providerBadge.style.background = 'rgba(16, 185, 129, 0.2)';
    elements.providerBadge.style.color = '#34d399';
  } else {
    elements.providerBadge.textContent = `Claude API`;
    elements.providerBadge.style.background = 'rgba(168, 85, 247, 0.2)';
    elements.providerBadge.style.color = '#c084fc';
  }
}

function setupToolToggles() {
  const tools = ['web_search', 'read_url', 'execute_code', 'calculator'];
  tools.forEach(t => {
    const chk = document.getElementById(`tool-${t}`);
    if (chk) {
      chk.checked = state.enabledTools.includes(t);
      chk.addEventListener('change', e => {
        state.toggleTool(t, e.target.checked);
        showToast(`${t} tool ${e.target.checked ? 'enabled' : 'disabled'}`);
      });
    }
  });
}

// Rendering Functions
export function renderPersonas() {
  if (!elements.personaList) return;
  elements.personaList.innerHTML = PERSONAS.map(p => `
    <div class="persona-card ${p.id === state.activePersona.id ? 'active' : ''}" data-id="${p.id}">
      <div class="persona-icon" style="background:${p.bg}">${p.icon}</div>
      <div class="persona-info">
        <div class="persona-name">${p.name}</div>
        <div class="persona-desc">${p.desc}</div>
      </div>
      ${p.id === state.activePersona.id ? '<div class="active-dot"></div>' : ''}
    </div>
  `).join('');
}

export function renderQuickPrompts() {
  if (!elements.quickPrompts) return;
  elements.quickPrompts.innerHTML = state.activePersona.prompts.map(p => `
    <button class="quick-prompt" data-prompt="${p}">
      <strong>${p.split(' ').slice(0, 3).join(' ')}…</strong>${p}
    </button>
  `).join('');
}

function setPersona(id) {
  const selected = state.setPersona(id);
  if (selected) {
    elements.personaBarAvatar.textContent = selected.icon;
    elements.personaBarAvatar.style.background = selected.bg;
    elements.personaBarName.textContent = selected.name;
    elements.personaBarStatus.textContent = 'Network Connected · Ready';
    
    renderPersonas();
    renderQuickPrompts();
    clearMessages();
    updateStats();
    updateCtxBar();
  }
}

function setMode(mode, btnElement) {
  const current = state.setMode(mode);
  if (current) {
    document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
    if (btnElement) {
      btnElement.classList.add('active');
    }
    elements.statMode.textContent = current.label;
  }
}

function setupInput() {
  const input = elements.chatInput;
  if (!input) return;

  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 140) + 'px';
    elements.charCount.textContent = input.value.length + ' chars';
    updateSendBtn();
    updateCtxBar();
  });

  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!state.isStreaming) {
        sendMessage();
      }
    }
  });
}

function updateSendBtn() {
  const val = elements.chatInput.value.trim();
  elements.sendBtn.disabled = !val || state.isStreaming;
}

function updateCtxBar() {
  const approxTokens = Math.min((state.totalTokens + state.conversationHistory.length * 50) / 2000, 1);
  const pct = Math.round(approxTokens * 100);
  elements.ctxBar.style.width = pct + '%';
  elements.ctxPct.textContent = pct + '%';
}

function usePrompt(prompt) {
  elements.chatInput.value = prompt;
  elements.chatInput.dispatchEvent(new Event('input'));
  elements.chatInput.focus();
}

export function clearChat() {
  state.clearHistory();
  clearMessages();
  updateStats();
  updateCtxBar();
}

export function renderWelcomeScreen() {
  elements.messages.innerHTML = `
    <div class="welcome" id="welcome-screen">
      <div class="welcome-icon">✦</div>
      <h2>What can I help you build or search?</h2>
      <p>Autonomous Agentic AI connected independently to the network with zero API key required.</p>
      
      <div style="display: flex; gap: 8px; justify-content: center; margin: 12px 0; flex-wrap: wrap;">
        <span style="background: rgba(59,130,246,0.15); color: #60a5fa; padding: 4px 10px; border-radius: 12px; font-size: 11px;">🔍 Live Web Search</span>
        <span style="background: rgba(16,185,129,0.15); color: #34d399; padding: 4px 10px; border-radius: 12px; font-size: 11px;">📄 Web Scraper</span>
        <span style="background: rgba(168,85,247,0.15); color: #c084fc; padding: 4px 10px; border-radius: 12px; font-size: 11px;">⚡ JS Code Execution</span>
        <span style="background: rgba(245,158,11,0.15); color: #fbbf24; padding: 4px 10px; border-radius: 12px; font-size: 11px;">🧠 ReAct Thought Loop</span>
      </div>

      <div class="quick-prompts" id="quick-prompts"></div>
    </div>`;
    
  elements.quickPrompts = document.getElementById('quick-prompts');
  renderQuickPrompts();
}

function clearMessages() {
  renderWelcomeScreen();
}

function hideWelcome() {
  const w = document.getElementById('welcome-screen');
  if (w) w.remove();
}

function addMessage(role, content) {
  hideWelcome();
  const isUser = role === 'user';
  const id = 'msg-' + Date.now();
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const div = document.createElement('div');
  div.className = `message ${isUser ? 'user' : 'ai'}`;
  div.id = id;

  div.innerHTML = `
    <div class="msg-avatar ${isUser ? 'user' : 'ai'}">${isUser ? '👤' : state.activePersona.icon}</div>
    <div class="msg-body">
      <div class="msg-meta">
        <span class="msg-name">${isUser ? 'You' : state.activePersona.name}</span>
        <span>${time}</span>
      </div>
      <div class="msg-bubble ${isUser ? 'user' : 'ai'}" id="${id}-bubble">
        ${isUser ? escapeHtml(content) : renderMarkdown(content)}
      </div>
      ${!isUser ? `<div class="msg-actions">
        <button class="msg-action-btn" data-copy-id="${id}-bubble">Copy</button>
      </div>` : ''}
    </div>`;

  elements.messages.appendChild(div);
  elements.messages.scrollTop = elements.messages.scrollHeight;
  return id;
}

function showTyping() {
  hideWelcome();
  const div = document.createElement('div');
  div.className = 'message ai';
  div.id = 'typing-indicator';
  div.innerHTML = `
    <div class="msg-avatar ai">${state.activePersona.icon}</div>
    <div class="msg-body">
      <div class="typing-indicator">
        <div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div>
      </div>
    </div>`;
  elements.messages.appendChild(div);
  elements.messages.scrollTop = elements.messages.scrollHeight;
}

function hideTyping() {
  const t = document.getElementById('typing-indicator');
  if (t) t.remove();
}

function updateStats() {
  elements.statMsgs.textContent = state.messageCount;
  elements.statTokens.textContent = state.totalTokens > 999 
    ? (state.totalTokens / 1000).toFixed(1) + 'k' 
    : state.totalTokens;
  
  const avg = state.latencies.length 
    ? Math.round(state.latencies.reduce((a, b) => a + b, 0) / state.latencies.length / 100) / 10 
    : 0;
  elements.statTime.textContent = avg + 's';
}

// Agent Step Card Renderer in UI
function renderAgentStepCard(msgBubbleId, stepEvent) {
  const bubble = document.getElementById(msgBubbleId);
  if (!bubble) return;

  const stepDiv = document.createElement('div');
  stepDiv.className = 'agent-step-card';
  stepDiv.style.margin = '8px 0';
  stepDiv.style.borderRadius = '8px';
  stepDiv.style.background = 'var(--surface2)';
  stepDiv.style.border = '1px solid var(--border2)';
  stepDiv.style.padding = '10px 12px';
  stepDiv.style.fontSize = '13px';

  if (stepEvent.type === 'thought') {
    stepDiv.innerHTML = `
      <div style="font-weight: 600; color: #a78bfa; margin-bottom: 4px; display: flex; align-items: center; gap: 6px;">
        <span>💭 Step ${stepEvent.step}: Agent Thought</span>
      </div>
      <div style="color: var(--text2); font-style: italic;">${escapeHtml(stepEvent.content)}</div>
    `;
  } else if (stepEvent.type === 'tool_call') {
    stepDiv.style.borderColor = 'rgba(59, 130, 246, 0.4)';
    stepDiv.innerHTML = `
      <div style="font-weight: 600; color: #60a5fa; margin-bottom: 4px; display: flex; align-items: center; gap: 6px;">
        <span>🛠️ Executing Tool: <code>${escapeHtml(stepEvent.toolName)}</code></span>
      </div>
      <pre style="background: rgba(0,0,0,0.3); padding: 6px; border-radius: 4px; margin-top: 4px; overflow-x: auto;"><code>${escapeHtml(JSON.stringify(stepEvent.toolArgs, null, 2))}</code></pre>
    `;
  } else if (stepEvent.type === 'tool_result') {
    stepDiv.style.borderColor = 'rgba(16, 185, 129, 0.4)';
    stepDiv.innerHTML = `
      <details>
        <summary style="font-weight: 600; color: #34d399; cursor: pointer;">👁️ Observation: Tool Result (${escapeHtml(stepEvent.toolName)})</summary>
        <pre style="background: rgba(0,0,0,0.3); padding: 8px; border-radius: 4px; margin-top: 6px; max-height: 250px; overflow-y: auto;"><code>${escapeHtml(JSON.stringify(stepEvent.result, null, 2))}</code></pre>
      </details>
    `;
  }

  bubble.appendChild(stepDiv);
  elements.messages.scrollTop = elements.messages.scrollHeight;
}

// Sending Logic
async function sendMessage() {
  const input = elements.chatInput;
  const text = input.value.trim();
  if (!text || state.isStreaming) return;

  input.value = '';
  input.style.height = 'auto';
  elements.charCount.textContent = '0 chars';
  state.isStreaming = true;
  updateSendBtn();

  addMessage('user', text);
  state.addMessage('user', text);

  showTyping();
  const startTime = Date.now();

  // Create assistant message container
  hideTyping();
  const msgId = addMessage('ai', '');
  const bubbleId = msgId + '-bubble';
  lastAiMsgId = bubbleId;
  const bubble = document.getElementById(bubbleId);
  if (bubble) bubble.innerHTML = '';

  try {
    const finalAnswer = await executeAgentChat(text, stepEvent => {
      if (stepEvent.type === 'final_answer') {
        const answerDiv = document.createElement('div');
        answerDiv.className = 'agent-final-answer';
        answerDiv.style.marginTop = '12px';
        answerDiv.innerHTML = renderMarkdown(stepEvent.content);
        bubble.appendChild(answerDiv);
      } else {
        renderAgentStepCard(bubbleId, stepEvent);
      }
    });

    state.addMessage('assistant', finalAnswer);
    const elapsed = Date.now() - startTime;
    state.addLatency(elapsed);
    state.addTokens(Math.ceil(finalAnswer.length / 4));

    elements.personaBarStatus.textContent = `Completed in ${(elapsed / 1000).toFixed(1)}s`;

  } catch (err) {
    if (bubble) {
      bubble.innerHTML = `<div style="color: #ef4444;">⚠️ Execution Error: ${escapeHtml(err.message)}</div>`;
    }
  }

  state.isStreaming = false;
  updateSendBtn();
  updateStats();
  updateCtxBar();
}

function copyMsg(bubbleId) {
  const el = document.getElementById(bubbleId);
  if (el) {
    navigator.clipboard.writeText(el.innerText)
      .then(() => showToast('Copied to clipboard'))
      .catch(() => {});
  }
}

export function copyLast() {
  if (lastAiMsgId) copyMsg(lastAiMsgId);
}

function showToast(text) {
  const toast = document.createElement('div');
  toast.textContent = text;
  toast.style.position = 'fixed';
  toast.style.bottom = '80px';
  toast.style.left = '50%';
  toast.style.transform = 'translateX(-50%)';
  toast.style.background = 'var(--surface3)';
  toast.style.border = '1px solid var(--border2)';
  toast.style.padding = '8px 16px';
  toast.style.borderRadius = '20px';
  toast.style.fontSize = '12px';
  toast.style.color = 'var(--text)';
  toast.style.zIndex = '2000';
  toast.style.boxShadow = '0 8px 16px rgba(0,0,0,0.4)';
  toast.style.opacity = '0';
  toast.style.transition = 'opacity 0.2s';
  
  document.body.appendChild(toast);
  setTimeout(() => toast.style.opacity = '1', 50);
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 200);
  }, 2000);
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderMarkdown(text) {
  if (!text) return '';
  return text
    .replace(/```(\w*)\n?([\s\S]*?)```/g, (_, lang, code) =>
      `<pre><code>${escapeHtml(code.trim())}</code></pre>`)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/^### (.+)$/gm, '<h4 style="margin:8px 0 4px;font-size:14px;font-weight:600">$1</h4>')
    .replace(/^## (.+)$/gm, '<h3 style="margin:10px 0 4px;font-size:15px;font-weight:600">$1</h3>')
    .replace(/^# (.+)$/gm, '<h2 style="margin:10px 0 6px;font-size:16px;font-weight:700">$1</h2>')
    .replace(/^- (.+)$/gm, '<li style="margin-left:16px;margin-top:3px">$1</li>')
    .replace(/^(\d+)\. (.+)$/gm, '<li style="margin-left:16px;margin-top:3px">$2</li>')
    .replace(/\n\n/g, '<br><br>')
    .replace(/\n/g, '<br>');
}

// Setup Global Listeners
function setupEventListeners() {
  elements.personaList.addEventListener('click', e => {
    const card = e.target.closest('.persona-card');
    if (card) setPersona(card.dataset.id);
  });

  elements.messages.addEventListener('click', e => {
    const qPrompt = e.target.closest('.quick-prompt');
    if (qPrompt) usePrompt(qPrompt.dataset.prompt);
  });

  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      const text = e.target.textContent.toLowerCase();
      if (text.includes('standard')) setMode('standard', e.target);
      else if (text.includes('concise')) setMode('concise', e.target);
      else if (text.includes('expert')) setMode('expert', e.target);
    });
  });

  const openModal = () => {
    if (elements.providerSelect) elements.providerSelect.value = state.provider;
    if (elements.ollamaHostInput) elements.ollamaHostInput.value = state.ollamaHost;
    if (elements.ollamaModelInput) elements.ollamaModelInput.value = state.ollamaModel;
    if (elements.backendUrlInput) elements.backendUrlInput.value = config.getBackendUrl();
    if (elements.apiKeyInput) elements.apiKeyInput.value = state.apiKey;
    elements.settingsModal.classList.add('active');
  };

  const closeModal = () => elements.settingsModal.classList.remove('active');

  if (elements.openSettingsBtn) elements.openSettingsBtn.addEventListener('click', openModal);
  if (elements.closeSettingsBtn) elements.closeSettingsBtn.addEventListener('click', closeModal);
  if (elements.cancelSettingsBtn) elements.cancelSettingsBtn.addEventListener('click', closeModal);

  if (elements.saveSettingsBtn) {
    elements.saveSettingsBtn.addEventListener('click', () => {
      if (elements.providerSelect) state.setProvider(elements.providerSelect.value);
      if (elements.ollamaHostInput && elements.ollamaModelInput) {
        state.setOllamaSettings(elements.ollamaHostInput.value, elements.ollamaModelInput.value);
      }
      if (elements.backendUrlInput) {
        config.setBackendUrl(elements.backendUrlInput.value);
      }
      if (elements.apiKeyInput) state.setApiKey(elements.apiKeyInput.value);
      updateProviderBadge();
      closeModal();
      showToast('Settings saved successfully');
    });
  }

  elements.settingsModal.addEventListener('click', e => {
    if (e.target === elements.settingsModal) closeModal();
  });
}
export { sendMessage };
