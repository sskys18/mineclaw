import type { CoreMessage } from 'ai';
import type { Session } from './types.js';
import { SessionStore } from './store.js';
import { getConfig } from '../config/loader.js';
import { createSubLogger } from '../infra/logger.js';
import { nowISO } from '../shared/utils.js';

const log = createSubLogger('sessions');

let instance: SessionManager | null = null;

export class SessionManager {
  private store: SessionStore;
  // In-memory cache of recent messages per session
  private cache = new Map<string, CoreMessage[]>();
  private sessionMeta = new Map<string, Session>();

  constructor(store?: SessionStore) {
    this.store = store || new SessionStore();
  }

  getHistory(sessionKey: string): CoreMessage[] {
    if (this.cache.has(sessionKey)) {
      return this.cache.get(sessionKey)!;
    }

    // Load from store
    const entries = this.store.readBySessionKey(sessionKey);
    const messages: CoreMessage[] = [];
    for (const entry of entries) {
      if (entry.type === 'message' && entry.message) {
        messages.push(entry.message);
      }
    }

    // Apply max history limit
    const cfg = getConfig();
    const maxHistory = cfg.session.maxHistory;
    const trimmed = messages.length > maxHistory ? messages.slice(-maxHistory) : messages;

    this.cache.set(sessionKey, trimmed);
    return trimmed;
  }

  appendMessage(sessionKey: string, message: CoreMessage): void {
    // Append to JSONL store
    this.store.append({
      ts: nowISO(),
      sessionKey,
      type: 'message',
      message,
    });

    // Update cache
    const history = this.cache.get(sessionKey) || [];
    history.push(message);

    // Trim if over limit
    const cfg = getConfig();
    if (history.length > cfg.session.maxHistory) {
      history.splice(0, history.length - cfg.session.maxHistory);
    }

    this.cache.set(sessionKey, history);

    // Update metadata
    const meta = this.sessionMeta.get(sessionKey) || {
      key: sessionKey,
      agentId: sessionKey.split(':')[1] || 'main',
      createdAt: nowISO(),
      updatedAt: nowISO(),
      messageCount: 0,
    };
    meta.updatedAt = nowISO();
    meta.messageCount = history.length;
    this.sessionMeta.set(sessionKey, meta);
  }

  listSessions(): Session[] {
    // Build from store if cache is empty
    if (this.sessionMeta.size === 0) {
      const keys = this.store.getSessionKeys();
      for (const key of keys) {
        const entries = this.store.readBySessionKey(key);
        const messages = entries.filter((e) => e.type === 'message');
        if (messages.length > 0) {
          this.sessionMeta.set(key, {
            key,
            agentId: key.split(':')[1] || 'main',
            createdAt: messages[0].ts,
            updatedAt: messages[messages.length - 1].ts,
            messageCount: messages.length,
          });
        }
      }
    }

    return [...this.sessionMeta.values()].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
  }

  getSessionPreview(sessionKey: string, count = 5): CoreMessage[] {
    const history = this.getHistory(sessionKey);
    return history.slice(-count);
  }

  resetSession(sessionKey: string): void {
    this.store.clear(sessionKey);
    this.cache.delete(sessionKey);
    this.sessionMeta.delete(sessionKey);
    log.info({ sessionKey }, 'Session reset');
  }

  patchSession(sessionKey: string, updates: Partial<Session>): void {
    const meta = this.sessionMeta.get(sessionKey);
    if (meta) {
      Object.assign(meta, updates);
      this.sessionMeta.set(sessionKey, meta);
    }
  }
}

export function getSessionManager(): SessionManager {
  if (!instance) {
    instance = new SessionManager();
  }
  return instance;
}

export function setSessionManager(mgr: SessionManager): void {
  instance = mgr;
}
