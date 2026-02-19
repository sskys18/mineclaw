import { appendFileSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { sessionsFilePath } from '../infra/paths.js';
import type { SessionEntry } from './types.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('session-store');

export class SessionStore {
  private filePath: string;

  constructor(filePath?: string) {
    this.filePath = filePath || sessionsFilePath();
  }

  append(entry: SessionEntry): void {
    const line = JSON.stringify(entry) + '\n';
    appendFileSync(this.filePath, line, 'utf-8');
  }

  readAll(): SessionEntry[] {
    if (!existsSync(this.filePath)) return [];

    const content = readFileSync(this.filePath, 'utf-8');
    const entries: SessionEntry[] = [];

    for (const line of content.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        entries.push(JSON.parse(trimmed));
      } catch {
        log.warn({ line: trimmed.slice(0, 100) }, 'Skipping malformed session entry');
      }
    }

    return entries;
  }

  readBySessionKey(sessionKey: string): SessionEntry[] {
    return this.readAll().filter((e) => e.sessionKey === sessionKey);
  }

  clear(sessionKey: string): void {
    // Rewrite file without entries for this session key
    const entries = this.readAll().filter((e) => e.sessionKey !== sessionKey);
    const content = entries.map((e) => JSON.stringify(e)).join('\n') + (entries.length > 0 ? '\n' : '');
    writeFileSync(this.filePath, content, 'utf-8');
  }

  getSessionKeys(): string[] {
    const keys = new Set<string>();
    for (const entry of this.readAll()) {
      keys.add(entry.sessionKey);
    }
    return [...keys];
  }
}
