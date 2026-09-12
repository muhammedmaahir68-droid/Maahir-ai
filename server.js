import express from 'express';
import cors from 'cors';
import http from 'http';
import https from 'https';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import path from 'path';
import dotenv from 'dotenv';
import { 
  initDatabase, 
  getConversations, 
  saveConversation, 
  addMessageToDb, 
  getConversationMessages, 
  clearAllConversations, 
  updateStatsDb, 
  getStatsDb,
  saveEntityMemory,
  getMemoryGraph
} from './db.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = process.env.PORT || 3000;

const app = express();

const allowedOrigins = process.env.FRONTEND_URL 
  ? process.env.FRONTEND_URL.split(',').map(s => s.trim()) 
  : '*';

app.use(cors({
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-ollama-host']
}));

app.use(express.json());

// Initialize Database Connection on startup
initDatabase();

// Helper: HTTP/HTTPS Promise wrapper with SSL bypass and gzip decoding
function makeRequest(urlStr, options = {}) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(urlStr);
    const client = parsedUrl.protocol === 'https:' ? https : http;

    const reqOptions = {
      method: options.method || 'GET',
      rejectUnauthorized: false,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Encoding': 'gzip, deflate, identity',
        ...options.headers
      }
    };

    const req = client.request(parsedUrl, reqOptions, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        let redirectUrl = res.headers.location;
        if (!redirectUrl.startsWith('http')) {
          redirectUrl = new URL(redirectUrl, urlStr).toString();
        }
        return makeRequest(redirectUrl, options).then(resolve).catch(reject);
      }

      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const buffer = Buffer.concat(chunks);
        const encoding = res.headers['content-encoding'];
        let body = '';

        try {
          if (encoding === 'gzip') {
            body = zlib.gunzipSync(buffer).toString('utf-8');
          } else if (encoding === 'deflate') {
            body = zlib.inflateSync(buffer).toString('utf-8');
          } else {
            body = buffer.toString('utf-8');
          }
        } catch (e) {
          body = buffer.toString('utf-8');
        }

        resolve({ statusCode: res.statusCode, headers: res.headers, body });
      });
    });

    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

function htmlToText(html) {
  if (!html) return '';
  let text = html;
  text = text.replace(/<script[\s\S]*?<\/script>/gi, '');
  text = text.replace(/<style[\s\S]*?<\/style>/gi, '');
  text = text.replace(/<head[\s\S]*?<\/head>/gi, '');
  text = text.replace(/<h[1-6][^>]*>(.*?)<\/h[1-6]>/gi, '\n\n### $1\n\n');
  text = text.replace(/<p[^>]*>(.*?)<\/p>/gi, '\n$1\n');
  text = text.replace(/<br\s*\/?>/gi, '\n');
  text = text.replace(/<li[^>]*>(.*?)<\/li>/gi, '\n- $1');
  text = text.replace(/<a[^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gi, '$2 ($1)');
  text = text.replace(/<[^>]+>/g, '');
  return text.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\n\s*\n\s*\n/g, '\n\n').trim();
}

function parseDuckDuckGoResults(html) {
  const results = [];
  const resultRegex = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/div>)/gi;
  
  let match;
  while ((match = resultRegex.exec(html)) !== null && results.length < 8) {
    let rawUrl = match[1];
    const title = htmlToText(match[2]);
    const snippet = htmlToText(match[3] || match[4] || '');
    
    if (rawUrl.includes('uddg=')) {
      try {
        const u = new URL('https://duckduckgo.com' + rawUrl);
        rawUrl = decodeURIComponent(u.searchParams.get('uddg') || rawUrl);
      } catch {}
    }
    if (title && rawUrl) results.push({ title, url: rawUrl, snippet });
  }
  return results;
}

// API ROUTES
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'MaahirAI 4.0 Backend', version: '4.0.0', timestamp: new Date().toISOString() });
});

app.get('/api/search', async (req, res) => {
  const query = req.query.q;
  if (!query) return res.status(400).json({ error: 'Query parameter "q" is required' });
  try {
    const searchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const resp = await makeRequest(searchUrl);
    const results = parseDuckDuckGoResults(resp.body);
    res.json({ query, count: results.length, results });
  } catch (err) {
    res.status(500).json({ error: 'Failed to perform web search: ' + err.message });
  }
});

app.get('/api/fetch', async (req, res) => {
  const targetUrl = req.query.url;
  if (!targetUrl) return res.status(400).json({ error: 'Parameter "url" is required' });
  try {
    const resp = await makeRequest(targetUrl);
    const plainText = htmlToText(resp.body);
    res.json({ url: targetUrl, statusCode: resp.statusCode, contentLength: plainText.length, content: plainText.slice(0, 8000) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch web page: ' + err.message });
  }
});

app.post('/api/ollama/proxy', async (req, res) => {
  try {
    const ollamaHost = req.headers['x-ollama-host'] || 'http://127.0.0.1:11434';
    const resp = await makeRequest(`${ollamaHost}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body)
    });
    res.status(resp.statusCode).send(resp.body);
  } catch (err) {
    res.status(502).json({ error: 'Could not connect to Ollama: ' + err.message });
  }
});

// Google Gemini 3.8 / Flash Ultra AI Endpoint
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-flash-latest';

app.post('/api/gemini/chat', async (req, res) => {
  try {
    const { messages, system, model } = req.body;
    const apiKey = req.headers['x-gemini-key'] || GEMINI_API_KEY;
    const targetModel = model || GEMINI_MODEL;

    const contents = (messages || []).map(m => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: m.content }]
    }));

    const bodyPayload = {
      contents,
      generationConfig: { temperature: 0.7 }
    };
    if (system && system.trim()) {
      bodyPayload.system_instruction = { parts: [{ text: system.trim() }] };
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent`;
    const resp = await makeRequest(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-goog-api-key': apiKey
      },
      body: JSON.stringify(bodyPayload)
    });

    if (resp.statusCode >= 400) {
      return res.status(resp.statusCode).send(resp.body);
    }

    const data = JSON.parse(resp.body);
    const answer = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    res.json({ response: answer, model: targetModel });
  } catch (err) {
    res.status(500).json({ error: 'Gemini request failed: ' + err.message });
  }
});

// Database CRUD Endpoints
app.get('/api/conversations', async (req, res) => {
  res.json(await getConversations());
});

app.post('/api/conversations', async (req, res) => {
  const { id, personaId, title } = req.body;
  res.json(await saveConversation(id, personaId, title));
});

app.get('/api/conversations/:id/messages', async (req, res) => {
  res.json(await getConversationMessages(req.params.id));
});

app.post('/api/conversations/:id/messages', async (req, res) => {
  const { id, role, content, stepData } = req.body;
  res.json(await addMessageToDb(id || ('msg-' + Date.now()), req.params.id, role, content, stepData));
});

app.delete('/api/conversations', async (req, res) => {
  await clearAllConversations();
  res.json({ success: true, message: 'All conversations cleared' });
});

app.get('/api/stats', async (req, res) => {
  res.json(await getStatsDb());
});

app.post('/api/stats', async (req, res) => {
  const { messageCount, tokens, latencyMs } = req.body;
  await updateStatsDb(messageCount || 0, tokens || 0, latencyMs || 0);
  res.json({ success: true });
});

// Entity Memory Graph Endpoints
app.get('/api/memory/graph', async (req, res) => {
  res.json(await getMemoryGraph());
});

app.post('/api/memory/entity', async (req, res) => {
  const { subject, predicate, object, metadata } = req.body;
  if (!subject || !predicate || !object) return res.status(400).json({ error: 'subject, predicate, and object are required' });
  const result = await saveEntityMemory(subject, predicate, object, metadata);
  res.json(result);
});

// Serve static assets for local hosting
app.use(express.static(__dirname));

app.listen(PORT, () => {
  console.log(`\n==================================================`);
  console.log(`🚀 MaahirAI 4.0 Backend API active on port: ${PORT}`);
  console.log(`🏥 Health Check: http://localhost:${PORT}/api/health`);
  console.log(`==================================================\n`);
});
