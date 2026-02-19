import type { MineclawConfig, AgentConfig } from '../config/types.js';

const DEFAULT_AGENT_ID = 'main';

export function resolveAgent(config: MineclawConfig, agentId?: string): AgentConfig {
  const targetId = (agentId || config.agents.default || DEFAULT_AGENT_ID).toLowerCase();
  const agents = config.agents.list;

  const found = agents.find((a) => a.id.toLowerCase() === targetId);
  if (found) return found;

  // Fallback to default agent
  const defaultAgent = agents.find((a) => a.id.toLowerCase() === config.agents.default.toLowerCase());
  if (defaultAgent) return defaultAgent;

  // Fallback to first agent
  if (agents.length > 0) return agents[0];

  // No agents configured, return a minimal default
  return {
    id: DEFAULT_AGENT_ID,
    displayName: 'Mineclaw',
    model: 'claude-sonnet-4-20250514',
    systemPrompt: 'You are Mineclaw, a helpful personal AI assistant.',
    maxSteps: 10,
  };
}

export function listAgents(config: MineclawConfig): AgentConfig[] {
  return config.agents.list;
}

export function resolveDefaultAgentId(config: MineclawConfig): string {
  return config.agents.default || DEFAULT_AGENT_ID;
}
