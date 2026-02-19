import { generateText, type CoreMessage } from 'ai';
import { resolveAgent } from './agent-scope.js';
import { selectModel } from './model-select.js';
import { enforceToolPolicy } from './tool-policy.js';
import { resolveSystemPrompt } from './bootstrap.js';
import { getConfig } from '../config/loader.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('subagent');

export interface SubagentOptions {
  agentId?: string;
  prompt: string;
  systemPrompt?: string;
  messages?: CoreMessage[];
  maxSteps?: number;
}

export async function runSubagent(opts: SubagentOptions): Promise<string> {
  const cfg = getConfig();
  const agentConfig = resolveAgent(cfg, opts.agentId);
  const model = selectModel(agentConfig);
  const tools = enforceToolPolicy(agentConfig);
  const system = opts.systemPrompt || resolveSystemPrompt(agentConfig);

  log.info({ agent: agentConfig.id }, 'Subagent run started');

  const messages: CoreMessage[] = opts.messages || [
    { role: 'user', content: opts.prompt },
  ];

  const result = await generateText({
    model,
    system,
    messages,
    tools: Object.keys(tools).length > 0 ? tools : undefined,
    maxSteps: opts.maxSteps || agentConfig.maxSteps || 5,
    temperature: agentConfig.temperature,
    maxTokens: agentConfig.maxTokens,
  });

  log.info({
    agent: agentConfig.id,
    tokens: result.usage?.totalTokens,
  }, 'Subagent run completed');

  return result.text;
}
