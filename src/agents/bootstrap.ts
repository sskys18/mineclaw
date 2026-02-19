import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { AgentConfig } from '../config/types.js';
import { getDataDir } from '../infra/paths.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('bootstrap');

export function resolveSystemPrompt(agentConfig: AgentConfig): string {
  const parts: string[] = [];

  // Load BOOT.md if it exists
  const bootMdPath = resolve(getDataDir(), 'BOOT.md');
  if (existsSync(bootMdPath)) {
    try {
      const bootContent = readFileSync(bootMdPath, 'utf-8').trim();
      if (bootContent) {
        parts.push(bootContent);
        log.debug('BOOT.md loaded');
      }
    } catch (err) {
      log.warn({ err }, 'Failed to load BOOT.md');
    }
  }

  // Load AGENTS.md if it exists
  const agentsMdPath = resolve(getDataDir(), 'AGENTS.md');
  if (existsSync(agentsMdPath)) {
    try {
      const agentsContent = readFileSync(agentsMdPath, 'utf-8').trim();
      if (agentsContent) {
        parts.push(agentsContent);
        log.debug('AGENTS.md loaded');
      }
    } catch (err) {
      log.warn({ err }, 'Failed to load AGENTS.md');
    }
  }

  // Agent's own system prompt
  if (agentConfig.systemPromptFile) {
    const promptPath = resolve(getDataDir(), agentConfig.systemPromptFile);
    if (existsSync(promptPath)) {
      try {
        const content = readFileSync(promptPath, 'utf-8').trim();
        if (content) parts.push(content);
      } catch (err) {
        log.warn({ err, path: promptPath }, 'Failed to load system prompt file');
      }
    }
  } else if (agentConfig.systemPrompt) {
    parts.push(agentConfig.systemPrompt);
  }

  if (parts.length === 0) {
    return 'You are Mineclaw, a helpful personal AI assistant.';
  }

  return parts.join('\n\n---\n\n');
}
