import { Database } from 'bun:sqlite';
import { existsSync } from 'node:fs';
import { memoryDbPath } from '../infra/paths.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('memory-schema');

let db: Database | null = null;

// Try to enable extension loading by using system SQLite (Homebrew) on macOS
const HOMEBREW_SQLITE_PATHS = [
  '/opt/homebrew/opt/sqlite/lib/libsqlite3.dylib',     // Apple Silicon
  '/usr/local/opt/sqlite3/lib/libsqlite3.dylib',        // Intel Mac
];

function tryEnableExtensions(): void {
  if (process.platform !== 'darwin') return;
  for (const p of HOMEBREW_SQLITE_PATHS) {
    if (existsSync(p)) {
      try {
        Database.setCustomSQLite(p);
        log.debug({ path: p }, 'Using Homebrew SQLite for extension support');
        return;
      } catch { /* continue */ }
    }
  }
}

// Call once at module load
tryEnableExtensions();

export function getMemoryDb(): Database {
  if (db) return db;
  db = initMemoryDb();
  return db;
}

export function initMemoryDb(dbPath?: string): Database {
  const path = dbPath || memoryDbPath();
  const database = new Database(path, { strict: true });

  // Enable WAL mode for better concurrent read performance
  database.run('PRAGMA journal_mode = WAL');
  database.run('PRAGMA foreign_keys = ON');

  // Load sqlite-vec extension
  try {
    const sqliteVec = require('sqlite-vec');
    sqliteVec.load(database);
    log.debug('sqlite-vec extension loaded');
  } catch (err) {
    log.warn({ err }, 'Failed to load sqlite-vec extension - vector search will use BM25 only');
  }

  // Create tables
  database.run(`
    -- Documents/chunks storage
    CREATE TABLE IF NOT EXISTS memory_chunks (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL,
      source_type TEXT NOT NULL DEFAULT 'session',
      content TEXT NOT NULL,
      context TEXT,
      metadata TEXT DEFAULT '{}',
      chunk_index INTEGER DEFAULT 0,
      token_count INTEGER DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      accessed_at TEXT NOT NULL DEFAULT (datetime('now')),
      access_count INTEGER DEFAULT 0,
      tags TEXT DEFAULT '[]'
    )
  `);

  database.run(`
    -- BM25 full-text search
    CREATE VIRTUAL TABLE IF NOT EXISTS memory_fts USING fts5(
      id UNINDEXED,
      content,
      context,
      tags,
      content=memory_chunks,
      content_rowid=rowid
    )
  `);

  // Triggers to keep FTS in sync
  database.run(`
    CREATE TRIGGER IF NOT EXISTS memory_fts_insert AFTER INSERT ON memory_chunks BEGIN
      INSERT INTO memory_fts(rowid, id, content, context, tags)
      VALUES (new.rowid, new.id, new.content, new.context, new.tags);
    END
  `);

  database.run(`
    CREATE TRIGGER IF NOT EXISTS memory_fts_delete AFTER DELETE ON memory_chunks BEGIN
      INSERT INTO memory_fts(memory_fts, rowid, id, content, context, tags)
      VALUES ('delete', old.rowid, old.id, old.content, old.context, old.tags);
    END
  `);

  database.run(`
    CREATE TRIGGER IF NOT EXISTS memory_fts_update AFTER UPDATE ON memory_chunks BEGIN
      INSERT INTO memory_fts(memory_fts, rowid, id, content, context, tags)
      VALUES ('delete', old.rowid, old.id, old.content, old.context, old.tags);
      INSERT INTO memory_fts(rowid, id, content, context, tags)
      VALUES (new.rowid, new.id, new.content, new.context, new.tags);
    END
  `);

  // Session compression tracking
  database.run(`
    CREATE TABLE IF NOT EXISTS compression_log (
      session_key TEXT PRIMARY KEY,
      compressed_at TEXT NOT NULL,
      original_count INTEGER,
      summary_chunk_id TEXT
    )
  `);

  // Indexes
  database.run('CREATE INDEX IF NOT EXISTS idx_chunks_source ON memory_chunks(source_id)');
  database.run('CREATE INDEX IF NOT EXISTS idx_chunks_type ON memory_chunks(source_type)');
  database.run('CREATE INDEX IF NOT EXISTS idx_chunks_created ON memory_chunks(created_at)');

  // Create vector table (requires sqlite-vec)
  try {
    database.run(`
      CREATE VIRTUAL TABLE IF NOT EXISTS memory_vec USING vec0(
        id TEXT PRIMARY KEY,
        embedding float[1536]
      )
    `);
    log.debug('Vector table created');
  } catch (err) {
    log.warn({ err }, 'Failed to create vector table - will use BM25 only');
  }

  log.info({ path }, 'Memory database initialized');
  db = database;
  return database;
}

export function closeMemoryDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}
