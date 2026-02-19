import type { HookEvent, HookDefinition } from './types.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('hooks');

const hooks = new Map<string, HookDefinition>();

export function registerHook(hook: HookDefinition): void {
  hooks.set(hook.id, hook);
  log.debug({ id: hook.id, events: hook.events }, 'Hook registered');
}

export function unregisterHook(id: string): void {
  hooks.delete(id);
}

export function listHooks(): HookDefinition[] {
  return [...hooks.values()];
}

export async function dispatchHookEvent(event: HookEvent, data: unknown): Promise<void> {
  const matching = [...hooks.values()].filter((h) => h.events.includes(event));

  for (const hook of matching) {
    try {
      await hook.handler(event, data);
    } catch (err) {
      log.error({ hookId: hook.id, event, err }, 'Hook handler failed');
    }
  }
}
