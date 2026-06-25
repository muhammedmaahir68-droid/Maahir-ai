import { state } from './state.js';

/**
 * Sends a message stream request to the Anthropic API and yields events as they arrive.
 * @yields {Object} The parsed event data from the stream.
 */
export async function* sendChatMessageStream() {
  if (!state.apiKey) {
    throw new Error('API key is missing. Please configure your Anthropic API key in Settings.');
  }

  const systemPrompt = state.getSystemPrompt();

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
      'x-api-key': state.apiKey
    },
    body: JSON.stringify({
      model: state.model,
      max_tokens: 1024,
      system: systemPrompt,
      stream: true,
      messages: state.conversationHistory
    })
  });

  if (!response.ok) {
    let errMsg = `HTTP Error ${response.status}`;
    try {
      const errorJson = await response.json();
      if (errorJson?.error?.message) {
        errMsg = errorJson.error.message;
      }
    } catch {}
    throw new Error(errMsg);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop(); // Hold onto incomplete last line

      for (const line of lines) {
        const cleanLine = line.trim();
        if (!cleanLine) continue;

        if (cleanLine.startsWith('data: ')) {
          const dataContent = cleanLine.slice(6).trim();
          if (dataContent === '[DONE]') continue;

          try {
            const parsed = JSON.parse(dataContent);
            yield parsed;
          } catch (err) {
            // Ignore JSON parsing errors for partial/incomplete chunks
          }
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}
export { state };
