import pkg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pkg;
const connectionString = process.env.DATABASE_URL;

let pool = null;
let isConnected = false;

// Fallback in-memory DB if no PostgreSQL DATABASE_URL is configured
const memoryDb = {
  conversations: [],
  messages: [],
  entities: [],
  stats: { id: 'global_stats', message_count: 0, total_tokens: 0, total_latency_ms: 0 }
};

if (connectionString) {
  pool = new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false }
  });
}

export async function initDatabase() {
  if (!pool) {
    console.log('ℹ️ DATABASE_URL not set. Operating with in-memory persistence fallback.');
    return false;
  }

  try {
    const client = await pool.connect();
    console.log('✅ Connected to PostgreSQL Database!');
    
    // Auto-create schema tables
    await client.query(`
      CREATE TABLE IF NOT EXISTS conversations (
        id VARCHAR(64) PRIMARY KEY,
        persona_id VARCHAR(64) NOT NULL DEFAULT 'general',
        title VARCHAR(255) NOT NULL DEFAULT 'New Chat',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS messages (
        id VARCHAR(64) PRIMARY KEY,
        conversation_id VARCHAR(64) REFERENCES conversations(id) ON DELETE CASCADE,
        role VARCHAR(32) NOT NULL,
        content TEXT NOT NULL,
        step_data JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS session_stats (
        id VARCHAR(64) PRIMARY KEY DEFAULT 'global_stats',
        message_count INT DEFAULT 0,
        total_tokens INT DEFAULT 0,
        total_latency_ms INT DEFAULT 0,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS entity_memory (
        id VARCHAR(64) PRIMARY KEY,
        subject VARCHAR(128) NOT NULL,
        predicate VARCHAR(64) NOT NULL,
        object VARCHAR(128) NOT NULL,
        metadata JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    client.release();
    isConnected = true;
    return true;
  } catch (err) {
    console.warn('⚠️ Could not initialize PostgreSQL DB:', err.message, '- Falling back to in-memory store.');
    isConnected = false;
    return false;
  }
}

// Conversation Database Operations
export async function getConversations() {
  if (pool && isConnected) {
    try {
      const res = await pool.query('SELECT * FROM conversations ORDER BY updated_at DESC');
      return res.rows;
    } catch (e) {
      console.error('DB getConversations error:', e.message);
    }
  }
  return memoryDb.conversations;
}

export async function saveConversation(id, personaId, title) {
  if (pool && isConnected) {
    try {
      await pool.query(`
        INSERT INTO conversations (id, persona_id, title, updated_at)
        VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
        ON CONFLICT (id) DO UPDATE 
        SET persona_id = $2, title = $3, updated_at = CURRENT_TIMESTAMP
      `, [id, personaId || 'general', title || 'New Chat']);
      return { id, personaId, title };
    } catch (e) {
      console.error('DB saveConversation error:', e.message);
    }
  }
  
  let existing = memoryDb.conversations.find(c => c.id === id);
  if (existing) {
    existing.persona_id = personaId;
    existing.title = title;
  } else {
    existing = { id, persona_id: personaId, title, created_at: new Date().toISOString() };
    memoryDb.conversations.push(existing);
  }
  return existing;
}

export async function addMessageToDb(id, conversationId, role, content, stepData = {}) {
  if (pool && isConnected) {
    try {
      await pool.query(`
        INSERT INTO messages (id, conversation_id, role, content, step_data)
        VALUES ($1, $2, $3, $4, $5)
      `, [id, conversationId, role, content, JSON.stringify(stepData)]);
      return { id, conversationId, role, content, stepData };
    } catch (e) {
      console.error('DB addMessageToDb error:', e.message);
    }
  }

  const msg = { id, conversation_id: conversationId, role, content, step_data: stepData, created_at: new Date().toISOString() };
  memoryDb.messages.push(msg);
  return msg;
}

export async function getConversationMessages(conversationId) {
  if (pool && isConnected) {
    try {
      const res = await pool.query('SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at ASC', [conversationId]);
      return res.rows;
    } catch (e) {
      console.error('DB getConversationMessages error:', e.message);
    }
  }
  return memoryDb.messages.filter(m => m.conversation_id === conversationId);
}

export async function clearAllConversations() {
  if (pool && isConnected) {
    try {
      await pool.query('DELETE FROM conversations');
      return true;
    } catch (e) {
      console.error('DB clearAllConversations error:', e.message);
    }
  }
  memoryDb.conversations = [];
  memoryDb.messages = [];
  return true;
}

export async function updateStatsDb(msgsCount, tokens, latencyMs) {
  if (pool && isConnected) {
    try {
      await pool.query(`
        INSERT INTO session_stats (id, message_count, total_tokens, total_latency_ms, updated_at)
        VALUES ('global_stats', $1, $2, $3, CURRENT_TIMESTAMP)
        ON CONFLICT (id) DO UPDATE
        SET message_count = session_stats.message_count + $1,
            total_tokens = session_stats.total_tokens + $2,
            total_latency_ms = session_stats.total_latency_ms + $3,
            updated_at = CURRENT_TIMESTAMP
      `, [msgsCount, tokens, latencyMs]);
      return true;
    } catch (e) {
      console.error('DB updateStatsDb error:', e.message);
    }
  }

  memoryDb.stats.message_count += msgsCount;
  memoryDb.stats.total_tokens += tokens;
  memoryDb.stats.total_latency_ms += latencyMs;
  return true;
}

export async function getStatsDb() {
  if (pool && isConnected) {
    try {
      const res = await pool.query("SELECT * FROM session_stats WHERE id = 'global_stats'");
      if (res.rows.length > 0) return res.rows[0];
    } catch (e) {
      console.error('DB getStatsDb error:', e.message);
    }
  }
  return memoryDb.stats;
}

// Entity Knowledge Graph Operations
export async function saveEntityMemory(subject, predicate, object, metadata = {}) {
  const id = `ent-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  if (pool && isConnected) {
    try {
      await pool.query(`
        INSERT INTO entity_memory (id, subject, predicate, object, metadata)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (id) DO UPDATE
        SET predicate = $3, object = $4, metadata = $5
      `, [id, subject, predicate, object, JSON.stringify(metadata)]);
      return { id, subject, predicate, object, metadata };
    } catch (e) {
      console.error('DB saveEntityMemory error:', e.message);
    }
  }

  const ent = { id, subject, predicate, object, metadata, created_at: new Date().toISOString() };
  memoryDb.entities.push(ent);
  return ent;
}

export async function getMemoryGraph() {
  if (pool && isConnected) {
    try {
      const res = await pool.query('SELECT * FROM entity_memory ORDER BY created_at DESC LIMIT 50');
      return res.rows;
    } catch (e) {
      console.error('DB getMemoryGraph error:', e.message);
    }
  }
  return memoryDb.entities;
}
