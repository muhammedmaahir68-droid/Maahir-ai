import { state } from './state.js';
import { runAgentLoop } from './agent.js';
import { config } from './config.js';

export async function executeAgentChat(userMessage, onAgentStep) {
  return await runAgentLoop({
    userPrompt: userMessage,
    onStep: onAgentStep
  });
}

// Database Synchronization Helpers
export async function syncConversationToDb(id, personaId, title) {
  const backendUrl = config.getBackendUrl();
  try {
    const resp = await fetch(`${backendUrl}/api/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, personaId, title })
    });
    return resp.ok;
  } catch (e) {
    return false;
  }
}

export async function syncMessageToDb(convId, msgId, role, content, stepData = {}) {
  const backendUrl = config.getBackendUrl();
  try {
    const resp = await fetch(`${backendUrl}/api/conversations/${convId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: msgId, role, content, stepData })
    });
    return resp.ok;
  } catch (e) {
    return false;
  }
}

export async function syncStatsToDb(messageCount, tokens, latencyMs) {
  const backendUrl = config.getBackendUrl();
  try {
    const resp = await fetch(`${backendUrl}/api/stats`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageCount, tokens, latencyMs })
    });
    return resp.ok;
  } catch (e) {
    return false;
  }
}

export async function clearRemoteConversations() {
  const backendUrl = config.getBackendUrl();
  try {
    const resp = await fetch(`${backendUrl}/api/conversations`, { method: 'DELETE' });
    return resp.ok;
  } catch (e) {
    return false;
  }
}

export { state };
