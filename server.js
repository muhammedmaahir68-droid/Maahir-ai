import express from 'express';
import cors from 'cors';
import http from 'http';
import https from 'https';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { 
  initDatabase, 
  getConversations, 
  saveConversation, 
  addMessageToDb, 
  getConversationMessages, 
  clearAllConversations, 
  updateStatsDb, 
  getStatsDb 
} from './db.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = process.env.PORT || 3000;

const app = express();

// Configure CORS for Vercel frontend requests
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
  text = text.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  return text.replace(/\n\s*\n\s*\n/g, '\n\n').trim();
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

// ----------------------------------------------------
// API ROUTES
// ----------------------------------------------------

// 1. Health check for Render
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'MaahirAI Backend',
    timestamp: new Date().toISOString()
  });
});

// 2. Network Search API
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

// 3. Web Page Reader API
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

// 4. Ollama Proxy Endpoint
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

// 5. Database CRUD Endpoints for Conversations & Messages
app.get('/api/conversations', async (req, res) => {
  const conversations = await getConversations();
  res.json(conversations);
});

app.post('/api/conversations', async (req, res) => {
  const { id, personaId, title } = req.body;
  if (!id) return res.status(400).json({ error: 'Conversation id is required' });
  const result = await saveConversation(id, personaId, title);
  res.json(result);
});

app.get('/api/conversations/:id/messages', async (req, res) => {
  const messages = await getConversationMessages(req.params.id);
  res.json(messages);
});

app.post('/api/conversations/:id/messages', async (req, res) => {
  const { id, role, content, stepData } = req.body;
  const msg = await addMessageToDb(id || ('msg-' + Date.now()), req.params.id, role, content, stepData);
  res.json(msg);
});

app.delete('/api/conversations', async (req, res) => {
  await clearAllConversations();
  res.json({ success: true, message: 'All conversations cleared' });
});

app.get('/api/stats', async (req, res) => {
  const stats = await getStatsDb();
  res.json(stats);
});

app.post('/api/stats', async (req, res) => {
  const { messageCount, tokens, latencyMs } = req.body;
  await updateStatsDb(messageCount || 0, tokens || 0, latencyMs || 0);
  res.json({ success: true });
});

// Serve static assets for local hosting
app.use(express.static(__dirname));

app.listen(PORT, () => {
  console.log(`\n==================================================`);
  console.log(`🚀 MaahirAI Backend API active on port: ${PORT}`);
  console.log(`🏥 Health Check: http://localhost:${PORT}/api/health`);
  console.log(`🌐 CORS Allowed Origins: ${allowedOrigins}`);
  console.log(`==================================================\n`);
});
