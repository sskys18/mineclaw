import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import type { HookEvent, HookDefinition } from './types.js';
import { registerHook } from './registry.js';
import { getDataDir } from '../infra/paths.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('hook-loader');

export function loadHooks(): void {
  // Load built-in hooks
  loadBuiltInHooks();

  // Load user hooks from HOOK.md files
  const userHooksDir = resolve(getDataDir(), 'hooks');
  loadHooksFromDir(userHooksDir);

  const projectHooksDir = resolve(process.cwd(), 'hooks');
  loadHooksFromDir(projectHooksDir);
}

function loadBuiltInHooks(): void {
  // Session memory hook
  registerHook({
    id: 'session-memory',
    name: 'Session Memory',
    description: 'Auto-indexes completed sessions into long-term memory',
    events: ['session.end', 'session.reset'],
    handler: async (event, data) => {
      const { indexSession } = await import('../memory/session-indexer.js');
      const sessionData = data as { sessionKey?: string };
      if (sessionData.sessionKey && event === 'session.end') {
        await indexSession(sessionData.sessionKey);
      }
    },
  });

  // Boot hook
  registerHook({
    id: 'boot-md',
    name: 'Boot MD',
    description: 'Loads BOOT.md content on startup',
    events: ['boot'],
    handler: async () => {
      log.debug('Boot hook fired');
    },
  });
}

function loadHooksFromDir(dir: string): void {
  if (!existsSync(dir)) return;

  try {
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const hookMdPath = join(dir, entry.name, 'HOOK.md');
        if (existsSync(hookMdPath)) {
          try {
            const content = readFileSync(hookMdPath, 'utf-8');
            const hook = parseHookMd(entry.name, content);
            if (hook) registerHook(hook);
          } catch (err) {
            log.warn({ err, hook: entry.name }, 'Failed to load hook');
          }
        }
      }
    }
  } catch (err) {
    log.debug({ dir, err }, 'Cannot read hooks directory');
  }
}

function parseHookMd(id: string, content: string): HookDefinition | null {
  const lines = content.split('\n');
  let name = id;
  let description = '';
  const events: HookEvent[] = [];

  for (const line of lines) {
    if (line.startsWith('# ')) name = line.slice(2).trim();
    else if (line.startsWith('description:')) description = line.slice(12).trim();
    else if (line.startsWith('events:')) {
      const evts = line.slice(7).trim().split(',').map((e) => e.trim()) as HookEvent[];
      events.push(...evts);
    }
  }

  if (events.length === 0) return null;

  return {
    id,
    name,
    description,
    events,
    handler: async () => {
      log.debug({ hookId: id }, 'User hook fired (no-op handler for HOOK.md)');
    },
  };
}
