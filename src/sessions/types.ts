import type { CoreMessage } from 'ai';

export interface Session {
  key: string;
  agentId: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  title?: string;
  metadata?: Record<string, unknown>;
}

export interface SessionEntry {
  ts: string;
  sessionKey: string;
  type: 'message' | 'meta';
  message?: CoreMessage;
  metadata?: Record<string, unknown>;
}
