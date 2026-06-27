import { PERSONAS } from './personas.js';
import { state, MODES } from './state.js';
import { sendChatMessageStream } from './api.js';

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
  
  // Settings Modal
  settingsModal: document.getElementById('settings-modal'),
  openSettingsBtn: document.getElementById('open-settings-btn'),
  closeSettingsBtn: document.getElementById('close-settings-btn'),
  saveSettingsBtn: document.getElementById('save-settings-btn'),
  cancelSettingsBtn: document.getElementById('cancel-settings-btn'),
  apiKeyInput: document.getElementById('api-key-input'),
  modelSelect: document.getElementById('model-select'),
  togglePasswordBtn: document.getElementById('toggle-password-btn'),
  apiKeyWarning: document.getElementById('api-key-warning')
};

let lastAiMsgId = null;

export function initUI() {
  renderPersonas();
  renderWelcomeScreen();
  setupInput();
  setupEventListeners();
  updateSendBtn();
  updateStats();
  updateCtxBar();
  updateApiKeyBadge();
  
  // Load saved configurations into forms
  elements.apiKeyInput.value = state.apiKey;
  elements.modelSelect.value = state.model;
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

function updateApiKeyBadge() {
  if (!elements.apiKeyWarning) return;
  if (state.apiKey) {
    elements.apiKeyWarning.style.display = 'none';
  } else {
    elements.apiKeyWarning.style.display = 'inline-block';
  }
}

function setPersona(id) {
  const selected = state.setPersona(id);
  if (selected) {
    elements.personaBarAvatar.textContent = selected.icon;
    elements.personaBarAvatar.style.background = selected.bg;
    elements.personaBarName.textContent = selected.name;
    elements.personaBarStatus.textContent = 'Powered by Claude · Ready';
    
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
  const isKeyMissing = !state.apiKey;
  elements.messages.innerHTML = `
    <div class="welcome" id="welcome-screen">
      <div class="welcome-icon">✦</div>
      <h2>What can I help you with?</h2>
      <p>Choose a persona from the sidebar or start chatting. I'm powered by Claude and ready to assist.</p>
      
      ${isKeyMissing ? `
        <div class="setup-card" id="welcome-setup-card">
          <h4>🔑 Get Started with MaahirAI</h4>
          <p>To begin, please enter your Anthropic API key below. It is stored securely in your browser's local storage.</p>
          <div class="setup-input-group">
            <input type="password" id="welcome-key-input" class="setup-input" placeholder="sk-ant-...">
            <button id="welcome-save-btn" class="setup-btn">Save Key</button>
          </div>
          <p style="font-size: 11px !important; color: var(--text3) !important;">Don't have a key? Get one from the <a href="https://console.anthropic.com/" target="_blank" class="setup-link">Anthropic Console</a>.</p>
        </div>
      ` : ''}
      
      <div class="quick-prompts" id="quick-prompts"></div>
    </div>`;
    
  // Re-bind quick prompts container reference
  elements.quickPrompts = document.getElementById('quick-prompts');
  renderQuickPrompts();
  
  if (isKeyMissing) {
    const welcomeKeyInput = document.getElementById('welcome-key-input');
    const welcomeSaveBtn = document.getElementById('welcome-save-btn');
    
    if (welcomeSaveBtn && welcomeKeyInput) {
      welcomeSaveBtn.addEventListener('click', () => {
        const key = welcomeKeyInput.value.trim();
        if (!key) return;
        state.setApiKey(key);
        elements.apiKeyInput.value = state.apiKey; // sync settings modal
        updateApiKeyBadge();
        showToast('API key configured successfully!');
        
        // Re-render the welcome screen now that key is set
        renderWelcomeScreen();
      });
      
      welcomeKeyInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          welcomeSaveBtn.click();
        }
      });
    }
  }
}

function clearMessages() {
  renderWelcomeScreen();
}

function hideWelcome() {
  const w = document.getElementById('welcome-screen');
  if (w) w.remove();
}

function addMessage(role, content, streaming = false) {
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
      <div class="msg-bubble ${isUser ? 'user' : 'ai'} ${streaming ? 'streaming' : ''}" id="${id}-bubble">
        ${isUser ? escapeHtml(content) : renderMarkdown(content)}
      </div>
      ${!isUser ? `<div class="msg-actions">
        <button class="msg-action-btn" data-copy-id="${id}-bubble">Copy</button>
        <button class="msg-action-btn" id="regen-btn">Regen</button>
      </div>` : ''}
    </div>`;

  elements.messages.appendChild(div);
  elements.messages.scrollTop = elements.messages.scrollHeight;
  return id;
}

function updateStreamBubble(id, text) {
  const bubble = document.getElementById(id + '-bubble');
  if (bubble) {
    bubble.innerHTML = renderMarkdown(text);
    elements.messages.scrollTop = elements.messages.scrollHeight;
  }
}

function finalizeStreamBubble(id) {
  const bubble = document.getElementById(id + '-bubble');
  if (bubble) {
    bubble.classList.remove('streaming');
  }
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

// Sending Logic
function addApiKeySetupMessage() {
  hideWelcome();
  const id = 'msg-setup-' + Date.now();
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const div = document.createElement('div');
  div.className = 'message ai';
  div.id = id;

  div.innerHTML = `
    <div class="msg-avatar ai">${state.activePersona.icon}</div>
    <div class="msg-body">
      <div class="msg-meta">
        <span class="msg-name">${state.activePersona.name}</span>
        <span>${time}</span>
      </div>
      <div class="msg-bubble ai" id="${id}-bubble">
        <div class="setup-card inline">
          <h4>🔑 Anthropic API Key Required</h4>
          <p>To chat with MaahirAI, you need to configure your API key. It will be stored securely in your local browser storage.</p>
          <div class="setup-input-group">
            <input type="password" id="${id}-key-input" class="setup-input" placeholder="sk-ant-...">
            <button id="${id}-save-btn" class="setup-btn">Save Key</button>
          </div>
          <p style="font-size: 11px !important; color: var(--text3) !important;">Don't have a key? Get one from the <a href="https://console.anthropic.com/" target="_blank" class="setup-link">Anthropic Console</a>.</p>
        </div>
      </div>
    </div>`;

  elements.messages.appendChild(div);
  elements.messages.scrollTop = elements.messages.scrollHeight;

  const keyInput = div.querySelector(`#${id}-key-input`);
  const saveBtn = div.querySelector(`#${id}-save-btn`);

  const handleSave = () => {
    const key = keyInput.value.trim();
    if (!key) return;
    state.setApiKey(key);
    elements.apiKeyInput.value = state.apiKey; // sync settings modal
    updateApiKeyBadge();
    showToast('API key configured successfully!');
    
    // Update the bubble to show success and a retry button
    const bubble = document.getElementById(`${id}-bubble`);
    if (bubble) {
      bubble.innerHTML = `
        <div style="color: var(--teal); font-weight: 500; display: flex; align-items: center; gap: 8px; margin-bottom: 8px;">
          <span>✓ API Key saved successfully!</span>
        </div>
        <p>Your API key has been saved. Click the button below to retry your message.</p>
        <button class="btn btn-primary" id="${id}-retry-btn" style="margin-top: 10px; padding: 6px 12px; font-size: 12px;">Retry Message</button>
      `;
      
      const retryBtn = bubble.querySelector(`#${id}-retry-btn`);
      if (retryBtn) {
        retryBtn.addEventListener('click', () => {
          // Remove this message block from the UI
          div.remove();
          
          // Pull the last user message from history to retry
          const lastUserMsg = state.conversationHistory[state.conversationHistory.length - 1];
          if (lastUserMsg && lastUserMsg.role === 'user') {
            elements.chatInput.value = lastUserMsg.content;
            // Pop it so sendMessage can push it again
            state.conversationHistory.pop();
            state.messageCount--;
            sendMessage();
          }
        });
      }
    }
  };

  saveBtn.addEventListener('click', handleSave);
  keyInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      handleSave();
    }
  });
}

async function sendMessage() {
  const input = elements.chatInput;
  const text = input.value.trim();
  if (!text || state.isStreaming) return;

  // Clear input
  input.value = '';
  input.style.height = 'auto';
  elements.charCount.textContent = '0 chars';
  state.isStreaming = true;
  updateSendBtn();

  // Add User Message
  addMessage('user', text);
  state.addMessage('user', text);

  // Show Typing
  showTyping();

  const startTime = Date.now();

  try {
    let fullText = '';
    let streamStarted = false;
    let msgId = null;

    // Call API and iterate on chunks
    for await (const chunk of sendChatMessageStream()) {
      if (!streamStarted) {
        hideTyping();
        msgId = addMessage('ai', '', true);
        lastAiMsgId = msgId + '-bubble';
        streamStarted = true;
      }

      if (chunk.type === 'content_block_delta' && chunk.delta?.text) {
        fullText += chunk.delta.text;
        updateStreamBubble(msgId, fullText);
      }
      if (chunk.type === 'message_delta' && chunk.usage) {
        state.addTokens(chunk.usage.output_tokens || 0);
      }
    }

    if (streamStarted && msgId) {
      finalizeStreamBubble(msgId);
    } else {
      // Stream ended without content block
      hideTyping();
    }

    state.addMessage('assistant', fullText);
    
    const elapsed = Date.now() - startTime;
    state.addLatency(elapsed);
    state.addTokens(Math.ceil(fullText.length / 4)); // Approximation for tokens
    
    elements.personaBarStatus.textContent = `Powered by Claude · Responded in ${(elapsed / 1000).toFixed(1)}s`;

  } catch (err) {
    hideTyping();
    if (err.message.includes('API key is missing')) {
      addApiKeySetupMessage();
    } else {
      addMessage('ai', `**Connection error.** ${err.message}\n\nPlease click on the **API Key** badge in the header to configure your credentials properly.`, false);
    }
    console.error(err);
  }

  state.isStreaming = false;
  updateSendBtn();
  updateStats();
  updateCtxBar();
}

function regenMsg() {
  const historyLen = state.conversationHistory.length;
  if (historyLen === 0) return;

  const lastMsg = state.conversationHistory[historyLen - 1];
  const lastFailed = lastMsg.role === 'user';

  if (lastFailed) {
    // Retrying a failed attempt where there is no AI message in history
    const allAiMsgs = elements.messages.querySelectorAll('.message.ai');
    if (allAiMsgs.length) {
      allAiMsgs[allAiMsgs.length - 1].remove();
    }
    
    elements.chatInput.value = lastMsg.content;
    state.conversationHistory.pop();
    state.messageCount--;
    
    sendMessage();
  } else if (historyLen >= 2) {
    // Regenerating a successful turn
    state.conversationHistory.pop(); // Remove assistant reply
    const lastUserMessage = state.conversationHistory[state.conversationHistory.length - 1];
    
    const allAiMsgs = elements.messages.querySelectorAll('.message.ai');
    if (allAiMsgs.length) {
      allAiMsgs[allAiMsgs.length - 1].remove();
    }
    
    // Decrement by 2 (for both the popped AI message and User message)
    // because sendMessage will re-add and increment them
    state.messageCount -= 2;
    elements.chatInput.value = lastUserMessage.content;
    state.conversationHistory.pop(); // Remove user message from history
    
    sendMessage();
  }
}

// Helpers
function copyMsg(bubbleId) {
  const el = document.getElementById(bubbleId);
  if (el) {
    navigator.clipboard.writeText(el.innerText)
      .then(() => {
        showToast('Copied to clipboard');
      })
      .catch(() => {});
  }
}

export function copyLast() {
  if (lastAiMsgId) {
    copyMsg(lastAiMsgId);
  }
}

function showToast(text) {
  // Mini non-intrusive toast notification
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
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderMarkdown(text) {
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
  // Persona changes (delegated event)
  elements.personaList.addEventListener('click', e => {
    const card = e.target.closest('.persona-card');
    if (card) {
      setPersona(card.dataset.id);
    }
  });

  // Quick prompt triggers (delegated event)
  elements.messages.addEventListener('click', e => {
    const qPrompt = e.target.closest('.quick-prompt');
    if (qPrompt) {
      usePrompt(qPrompt.dataset.prompt);
    }
  });

  // Mode changes
  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      // Find mode from action text or map
      const text = e.target.textContent.toLowerCase();
      if (text.includes('standard')) setMode('standard', e.target);
      else if (text.includes('concise')) setMode('concise', e.target);
      else if (text.includes('expert')) setMode('expert', e.target);
    });
  });

  // Copy buttons and regen buttons in message bubbles (delegated event)
  elements.messages.addEventListener('click', e => {
    const copyId = e.target.getAttribute('data-copy-id');
    if (copyId) {
      copyMsg(copyId);
    }
    if (e.target.id === 'regen-btn') {
      regenMsg();
    }
  });

  // Modal event listeners
  const openModal = () => {
    elements.apiKeyInput.value = state.apiKey;
    elements.modelSelect.value = state.model;
    elements.settingsModal.classList.add('active');
  };

  const closeModal = () => {
    elements.settingsModal.classList.remove('active');
  };

  if (elements.openSettingsBtn) elements.openSettingsBtn.addEventListener('click', openModal);
  if (elements.apiKeyWarning) elements.apiKeyWarning.addEventListener('click', openModal);
  if (elements.closeSettingsBtn) elements.closeSettingsBtn.addEventListener('click', closeModal);
  if (elements.cancelSettingsBtn) elements.cancelSettingsBtn.addEventListener('click', closeModal);

  if (elements.saveSettingsBtn) {
    elements.saveSettingsBtn.addEventListener('click', () => {
      state.setApiKey(elements.apiKeyInput.value);
      state.setModel(elements.modelSelect.value);
      updateApiKeyBadge();
      closeModal();
      showToast('Settings saved successfully');
      
      // Refresh welcome screen if visible
      if (document.getElementById('welcome-screen')) {
        renderWelcomeScreen();
      }
    });
  }

  // Toggle API key visibility
  if (elements.togglePasswordBtn) {
    elements.togglePasswordBtn.addEventListener('click', () => {
      const input = elements.apiKeyInput;
      if (input.type === 'password') {
        input.type = 'text';
        elements.togglePasswordBtn.textContent = 'Hide';
      } else {
        input.type = 'password';
        elements.togglePasswordBtn.textContent = 'Show';
      }
    });
  }

  // Close modal clicking backdrop
  elements.settingsModal.addEventListener('click', e => {
    if (e.target === elements.settingsModal) {
      closeModal();
    }
  });
}
export { sendMessage };
