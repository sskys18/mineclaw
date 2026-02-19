// Gateway frame types - follows OpenClaw protocol pattern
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
  error?: ErrorShape;
}

export interface EventFrame {
  type: 'event';
  event: string;
  payload?: unknown;
  seq?: number;
}

export type GatewayFrame = RequestFrame | ResponseFrame | EventFrame;

export interface ErrorShape {
  code: string;
  message: string;
  details?: unknown;
  retryable?: boolean;
  retryAfterMs?: number;
}

// Chat event types (START → CHUNK → TOOL → COMPLETE)
export type ChatEventType = 'start' | 'chunk' | 'tool-call' | 'tool-result' | 'complete' | 'error';

export interface ChatEvent {
  type: ChatEventType;
  sessionKey: string;
  requestId: string;
  // For 'chunk' events
  delta?: string;
  // For 'start'
  model?: string;
  agentId?: string;
  // For 'tool-call'
  toolCallId?: string;
  toolName?: string;
  args?: unknown;
  // For 'tool-result'
  result?: unknown;
  // For 'complete'
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
  finishReason?: string;
  // For 'error'
  error?: ErrorShape;
}

// Hello handshake
export interface HelloOk {
  type: 'hello-ok';
  protocol: number;
  server: {
    version: string;
    host?: string;
    connId: string;
  };
  features: {
    methods: string[];
    events: string[];
  };
  policy: {
    maxPayload: number;
    tickIntervalMs: number;
  };
}

// Connection context
export interface ConnectionContext {
  connId: string;
  authenticated: boolean;
  role?: 'operator' | 'node';
  scopes?: string[];
  deviceId?: string;
  clientInfo?: {
    displayName?: string;
    version?: string;
    platform?: string;
  };
}

// RPC method handler type
export type RpcHandler = (
  params: unknown,
  ctx: ConnectionContext,
) => Promise<unknown> | unknown;

// WebSocket with context
export interface GatewaySocket {
  ws: import('ws').WebSocket;
  ctx: ConnectionContext;
  alive: boolean;
}
