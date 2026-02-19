import { getMemoryDb } from './schema.js';
import { indexDocument, deleteBySource } from './manager.js';
import { getSessionManager } from '../sessions/manager.js';
import { getConfig } from '../config/loader.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('compressor');

// Compress old sessions:
// 1. Find sessions older than compressionAfterDays
// 2. Generate a summary using Claude Haiku
// 3. Index the summary as a memory chunk
// 4. Delete the original session data

export async function compressOldSessions(): Promise<number> {
  const cfg = getConfig();
  const maxAgeDays = cfg.memory.compressionAfterDays;
  const cutoff = new Date(Date.now() - maxAgeDays * 24 * 60 * 60 * 1000).toISOString();

  const db = getMemoryDb();
  const mgr = getSessionManager();

  // Find sessions older than cutoff that haven't been compressed
  const sessions = mgr.listSessions().filter(
    (s) => s.updatedAt < cutoff,
  );

  // Check which are already compressed
  const compressed = new Set<string>();
  try {
    const rows = db.prepare('SELECT session_key FROM compression_log').all() as Array<{ session_key: string }>;
    for (const row of rows) compressed.add(row.session_key);
  } catch { /* Table might not exist yet */ }

  const toCompress = sessions.filter((s) => !compressed.has(s.key));

  if (toCompress.length === 0) return 0;

  log.info({ count: toCompress.length, cutoff }, 'Compressing old sessions');

  let compressedCount = 0;

  for (const session of toCompress) {
    try {
      const history = mgr.getHistory(session.key);
      if (history.length < 2) continue;

      // Build conversation text
      const text = history.map((m) => {
        const role = m.role === 'user' ? 'User' : 'Assistant';
        const content = typeof m.content === 'string' ? m.content : JSON.stringify(m.content);
        return `${role}: ${content}`;
      }).join('\n\n');

      // Generate summary (using the agent runner would create a circular dep,
      // so we use a direct API call)
      const summary = await generateSummary(text);

      if (summary) {
        // Index the summary
        const chunkIds = await indexDocument({
          sourceId: `compressed:${session.key}`,
          sourceType: 'compressed_session',
          content: summary,
          metadata: {
            originalSessionKey: session.key,
            originalMessageCount: session.messageCount,
            compressedAt: new Date().toISOString(),
          },
          tags: ['compressed', 'session'],
        });

        // Delete original session memory entries
        deleteBySource(`session:${session.key}`);

        // Log compression
        db.prepare(`
          INSERT OR REPLACE INTO compression_log (session_key, compressed_at, original_count, summary_chunk_id)
          VALUES (@sessionKey, @compressedAt, @originalCount, @summaryChunkId)
        `).run({
          sessionKey: session.key,
          compressedAt: new Date().toISOString(),
          originalCount: session.messageCount,
          summaryChunkId: chunkIds[0] || null,
        });

        // Reset the original session
        mgr.resetSession(session.key);
        compressedCount++;

        log.info({ sessionKey: session.key, messages: session.messageCount }, 'Session compressed');
      }
    } catch (err) {
      log.error({ err, sessionKey: session.key }, 'Failed to compress session');
    }
  }

  return compressedCount;
}

async function generateSummary(conversationText: string): Promise<string | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    log.warn('No Anthropic API key for compression summaries');
    return null;
  }

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'content-type': 'application/json',
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 1000,
        messages: [{
          role: 'user',
          content: `Summarize this conversation concisely, preserving key facts, decisions, and any information that might be useful to recall later:\n\n${conversationText.slice(0, 10000)}`,
        }],
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) return null;

    const data = await response.json() as {
      content: Array<{ type: string; text?: string }>;
    };
    return data.content?.[0]?.text || null;
  } catch (err) {
    log.error({ err }, 'Summary generation failed');
    return null;
  }
}
