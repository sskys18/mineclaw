import type { AgentConfig } from '../config/types.js';
import type { CoreTool } from 'ai';
import { resolveToolsForAgent } from './tool-registry.js';

export function enforceToolPolicy(
  agentConfig: AgentConfig,
): Record<string, CoreTool> {
  return resolveToolsForAgent(
    agentConfig.tools?.allow,
    agentConfig.tools?.deny,
  );
}
