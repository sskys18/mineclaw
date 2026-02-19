import type { LanguageModel, CoreTool } from 'ai';
import type { AgentConfig } from '../config/types.js';

export interface ResolvedAgent {
  config: AgentConfig;
  model: LanguageModel;
  tools: Record<string, CoreTool>;
  systemPrompt: string;
}

export interface AgentRunOptions {
  sessionKey: string;
  agentId?: string;
  message: string;
  attachments?: Array<{ type: string; data: string | Buffer; name?: string }>;
  requestId: string;
  signal?: AbortSignal;
}

export interface AgentRunResult {
  text: string;
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
  finishReason?: string;
  toolCalls?: Array<{ id: string; name: string; args: unknown; result?: unknown }>;
}
