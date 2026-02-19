export interface RequestFrame {
  type: 'req';
  id: string;
  method: string;
  params?: unknown;
}

export interface ResponseFrame {
  type: 'res';
  id: string;
  ok: boolean;
  payload?: unknown;
  error?: { code: string; message: string };
}

export interface EventFrame {
  type: 'event';
  event: string;
  payload?: unknown;
  seq?: number;
}

export type GatewayFrame = RequestFrame | ResponseFrame | EventFrame;

export interface ChatEvent {
  type: 'start' | 'chunk' | 'tool-call' | 'tool-result' | 'complete' | 'error';
  sessionKey: string;
  requestId: string;
  delta?: string;
  model?: string;
  agentId?: string;
  toolCallId?: string;
  toolName?: string;
  args?: unknown;
  result?: unknown;
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
  finishReason?: string;
  error?: { code: string; message: string };
}

export interface Session {
  key: string;
  agentId: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  title?: string;
}

export interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
}
