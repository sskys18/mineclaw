import type { CoreTool } from 'ai';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('tools');

const registeredTools = new Map<string, CoreTool>();

export function registerTool(name: string, tool: CoreTool): void {
  registeredTools.set(name, tool);
  log.debug({ name }, 'Tool registered');
}

export function registerTools(tools: Record<string, CoreTool>): void {
  for (const [name, tool] of Object.entries(tools)) {
    registerTool(name, tool);
  }
}

export function getTool(name: string): CoreTool | undefined {
  return registeredTools.get(name);
}

export function listTools(): string[] {
  return [...registeredTools.keys()].sort();
}

export function getAllTools(): Record<string, CoreTool> {
  return Object.fromEntries(registeredTools);
}

export function resolveToolsForAgent(
  allow?: string[],
  deny?: string[],
): Record<string, CoreTool> {
  const allTools = getAllTools();

  if (allow && allow.length > 0) {
    // Only include explicitly allowed tools
    const result: Record<string, CoreTool> = {};
    for (const name of allow) {
      if (allTools[name]) result[name] = allTools[name];
    }
    return result;
  }

  if (deny && deny.length > 0) {
    // Include all except denied
    const denySet = new Set(deny);
    const result: Record<string, CoreTool> = {};
    for (const [name, tool] of Object.entries(allTools)) {
      if (!denySet.has(name)) result[name] = tool;
    }
    return result;
  }

  // Return all tools
  return { ...allTools };
}
