import { PERSONAS } from './personas.js';
import { state, MODES } from './state.js';
import { executeAgentChat } from './api.js';
import { executeAutonomousMission } from './mission.js';
import { runDeepResearch } from './deep_research.js';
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
  memoryGraphList: document.getElementById('memory-graph-list'),
  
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
  loadMemoryGraph();
  
  // Load saved configurations into forms
  if (elements.providerSelect) elements.providerSelect.value = state.provider;
  if (elements.ollamaHostInput) elements.ollamaHostInput.value = state.ollamaHost;
  if (elements.ollamaModelInput) elements.ollamaModelInput.value = state.ollamaModel;
  if (elements.apiKeyInput) elements.apiKeyInput.value = state.apiKey;
}

async function loadMemoryGraph() {
  if (!elements.memoryGraphList) return;
  const backendUrl = config.getBackendUrl();
  try {
    const resp = await fetch(`${backendUrl}/api/memory/graph`);
    if (resp.ok) {
      const items = await resp.json();
      if (items && items.length > 0) {
        elements.memoryGraphList.innerHTML = items.slice(0, 10).map(i => `
          <div style="margin-bottom: 4px; padding: 4px; background: rgba(0,0,0,0.2); border-radius: 4px;">
            <strong style="color: var(--teal);">${escapeHtml(i.subject)}</strong>
            <span style="color: var(--text3); font-size: 10px;">${escapeHtml(i.predicate)}</span>
            <span style="color: var(--accent2);">${escapeHtml(i.object)}</span>
          </div>
        `).join('');
        return;
      }
    }
  } catch (e) {}

  elements.memoryGraphList.innerHTML = `
    <div style="margin-bottom: 4px; padding: 4px; background: rgba(0,0,0,0.2); border-radius: 4px;">
      <strong style="color: var(--teal);">MaahirAI</strong>
      <span style="color: var(--text3); font-size: 10px;">uses</span>
      <span style="color: var(--accent2);">PostgreSQL</span>
    </div>
    <div style="margin-bottom: 4px; padding: 4px; background: rgba(0,0,0,0.2); border-radius: 4px;">
      <strong style="color: var(--teal);">MaahirAI 4.0</strong>
      <span style="color: var(--text3); font-size: 10px;">runs</span>
      <span style="color: var(--accent2);">Swarm Agents</span>
    </div>
  `;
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
  const input = document.getElementById('chat-input');
  const sendBtn = document.getElementById('send-btn');
  if (!input) return;

  const handleTextChange = () => {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 140) + 'px';
    const charCountEl = document.getElementById('char-count');
    if (charCountEl) charCountEl.textContent = input.value.length + ' chars';
    updateSendBtn();
    updateCtxBar();
  };

  input.addEventListener('input', handleTextChange);
  input.addEventListener('keyup', handleTextChange);
  input.addEventListener('change', handleTextChange);
  input.addEventListener('paste', () => setTimeout(handleTextChange, 10));

  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!state.isStreaming && input.value.trim()) {
        sendMessage();
      }
    }
  });

  const triggerSend = e => {
    if (e) e.preventDefault();
    const curVal = input.value.trim();
    if (!state.isStreaming && curVal) {
      sendMessage();
    }
  };

  if (sendBtn) {
    sendBtn.addEventListener('click', triggerSend);
    sendBtn.addEventListener('touchstart', triggerSend);
  }
}

function updateSendBtn() {
  const input = document.getElementById('chat-input');
  const btn = document.getElementById('send-btn');
  if (!input || !btn) return;
  const val = input.value.trim();
  btn.style.opacity = val && !state.isStreaming ? '1' : '0.4';
  btn.style.cursor = val && !state.isStreaming ? 'pointer' : 'default';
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
      <h2>MaahirAI 4.0 Autonomous Mission Platform</h2>
      <p>Multi-Agent Swarms, Deep Web Research, Self-Critique Loops, and PostgreSQL Entity Memory Graph.</p>
      
      <div style="display: flex; gap: 8px; justify-content: center; margin: 12px 0; flex-wrap: wrap;">
        <span style="background: rgba(139,92,246,0.2); color: #a78bfa; padding: 4px 10px; border-radius: 12px; font-size: 11px;">🧠 Planner Agent</span>
        <span style="background: rgba(59,130,246,0.2); color: #60a5fa; padding: 4px 10px; border-radius: 12px; font-size: 11px;">🔍 Research Agent</span>
        <span style="background: rgba(16,185,129,0.2); color: #34d399; padding: 4px 10px; border-radius: 12px; font-size: 11px;">⚡ Engineer Agent</span>
        <span style="background: rgba(245,158,11,0.2); color: #fbbf24; padding: 4px 10px; border-radius: 12px; font-size: 11px;">👁️ Critic Agent</span>
        <span style="background: rgba(236,72,153,0.2); color: #f472b6; padding: 4px 10px; border-radius: 12px; font-size: 11px;">📝 Synthesizer Agent</span>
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
  const msgsEl = document.getElementById('messages');
  if (!msgsEl) return 'msg-' + Date.now();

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

  msgsEl.appendChild(div);
  msgsEl.scrollTop = msgsEl.scrollHeight;
  return id;
}

function showTyping() {
  hideWelcome();
  const msgsEl = document.getElementById('messages');
  if (!msgsEl) return;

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
  msgsEl.appendChild(div);
  msgsEl.scrollTop = msgsEl.scrollHeight;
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

function renderMultiAgentStepCard(bubbleId, event) {
  const bubble = document.getElementById(bubbleId);
  if (!bubble) return;

  const card = document.createElement('div');
  card.className = 'multi-agent-step-card';
  card.style.margin = '8px 0';
  card.style.borderRadius = '8px';
  card.style.background = 'var(--surface2)';
  card.style.border = `1px solid ${event.agentBg || 'var(--accent)'}`;
  card.style.padding = '10px 12px';
  card.style.fontSize = '13px';

  card.innerHTML = `
    <div style="font-weight: 600; color: ${event.agentBg || 'var(--accent2)'}; margin-bottom: 4px; display: flex; align-items: center; gap: 6px;">
      <span>${event.agentIcon} ${escapeHtml(event.agentName)}</span>
      <span style="font-size: 10px; background: rgba(255,255,255,0.1); padding: 2px 6px; border-radius: 4px; text-transform: uppercase;">${escapeHtml(event.type)}</span>
    </div>
    <div style="color: var(--text);">${escapeHtml(event.content)}</div>
    ${event.data?.artifactHtml ? `<div style="margin-top: 8px;">${event.data.artifactHtml}</div>` : ''}
  `;

  bubble.appendChild(card);
  elements.messages.scrollTop = elements.messages.scrollHeight;
}

// Sending Logic
async function sendMessage() {
  const input = document.getElementById('chat-input');
  if (!input) return;
  const text = input.value.trim();
  if (!text || state.isStreaming) return;

  input.value = '';
  input.style.height = 'auto';
  const charCountEl = document.getElementById('char-count');
  if (charCountEl) charCountEl.textContent = '0 chars';
  state.isStreaming = true;
  updateSendBtn();

  addMessage('user', text);
  state.addMessage('user', text);

  showTyping();
  const startTime = Date.now();

  hideTyping();
  const msgId = addMessage('ai', '');
  const bubbleId = msgId + '-bubble';
  lastAiMsgId = bubbleId;
  const bubble = document.getElementById(bubbleId);
  if (bubble) bubble.innerHTML = '';

  try {
    if (state.currentMode === 'mission') {
      const res = await executeAutonomousMission(text, event => {
        renderMultiAgentStepCard(bubbleId, event);
      });
      state.addMessage('assistant', res.report);
    } else if (state.currentMode === 'research') {
      const res = await runDeepResearch(text, progress => {
        renderMultiAgentStepCard(bubbleId, {
          agentIcon: '🔍',
          agentName: 'Research Agent',
          agentBg: '#3b82f6',
          type: 'search',
          content: progress.status
        });
      });
      if (bubble) {
        const reportDiv = document.createElement('div');
        reportDiv.innerHTML = renderMarkdown(res.report);
        bubble.appendChild(reportDiv);
      }
      state.addMessage('assistant', res.report);
    } else {
      const finalAnswer = await executeAgentChat(text, stepEvent => {
        if (stepEvent.type === 'final_answer') {
          const answerDiv = document.createElement('div');
          answerDiv.className = 'agent-final-answer';
          answerDiv.style.marginTop = '12px';
          answerDiv.innerHTML = renderMarkdown(stepEvent.content);
          bubble.appendChild(answerDiv);
        } else {
          renderMultiAgentStepCard(bubbleId, {
            agentIcon: '🤖',
            agentName: 'ReAct Agent',
            agentBg: 'var(--accent)',
            type: stepEvent.type,
            content: stepEvent.content || stepEvent.toolName
          });
        }
      });

      if (bubble && finalAnswer) {
        let answerDiv = bubble.querySelector('.agent-final-answer');
        if (!answerDiv) {
          answerDiv = document.createElement('div');
          answerDiv.className = 'agent-final-answer';
          answerDiv.style.marginTop = '12px';
          bubble.appendChild(answerDiv);
        }
        answerDiv.innerHTML = renderMarkdown(finalAnswer);
      }

      state.addMessage('assistant', finalAnswer);
    }

    const elapsed = Date.now() - startTime;
    state.addLatency(elapsed);
    if (elements.personaBarStatus) elements.personaBarStatus.textContent = `Completed in ${(elapsed / 1000).toFixed(1)}s`;
    loadMemoryGraph();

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

function setupEventListeners() {
  elements.personaList.addEventListener('click', e => {
    const card = e.target.closest('.persona-card');
    if (card) setPersona(card.dataset.id);
  });

  elements.messages.addEventListener('click', e => {
    const qPrompt = e.target.closest('.quick-prompt');
    if (qPrompt) usePrompt(qPrompt.dataset.prompt);
  });

  const btnStd = document.getElementById('mode-std');
  const btnMission = document.getElementById('mode-mission');
  const btnResearch = document.getElementById('mode-research');

  if (btnStd) btnStd.addEventListener('click', e => setMode('standard', e.target));
  if (btnMission) btnMission.addEventListener('click', e => setMode('mission', e.target));
  if (btnResearch) btnResearch.addEventListener('click', e => setMode('research', e.target));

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
      if (elements.backendUrlInput) config.setBackendUrl(elements.backendUrlInput.value);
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
