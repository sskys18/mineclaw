import { indexDocument } from './manager.js';
import { getSessionManager } from '../sessions/manager.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('session-indexer');

// Auto-index completed sessions into memory
const indexedSessions = new Set<string>();

export async function indexSession(sessionKey: string): Promise<void> {
  if (indexedSessions.has(sessionKey)) return;

  const mgr = getSessionManager();
  const history = mgr.getHistory(sessionKey);

  if (history.length < 2) return; // Need at least one exchange

  // Build a text representation of the conversation
  const text = history.map((m) => {
    const role = m.role === 'user' ? 'User' : 'Assistant';
    const content = typeof m.content === 'string' ? m.content : JSON.stringify(m.content);
    return `${role}: ${content}`;
  }).join('\n\n');

  try {
    await indexDocument({
      sourceId: `session:${sessionKey}`,
      sourceType: 'session',
      content: text,
      metadata: {
        sessionKey,
        messageCount: history.length,
        indexedAt: new Date().toISOString(),
      },
      tags: ['session', sessionKey.split(':')[1] || 'main'],
    });

    indexedSessions.add(sessionKey);
    log.info({ sessionKey, messages: history.length }, 'Session indexed');
  } catch (err) {
    log.error({ err, sessionKey }, 'Failed to index session');
  }
}

export async function indexAllSessions(): Promise<void> {
  const mgr = getSessionManager();
  const sessions = mgr.listSessions();

  for (const session of sessions) {
    if (session.messageCount >= 2) {
      await indexSession(session.key);
    }
  }
}
