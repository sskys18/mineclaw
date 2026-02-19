// Session key format: agent:{agentId}:{channel}:{peerKind}:{peerId}
// or agent:{agentId}:main

const DEFAULT_AGENT_ID = 'main';
const DEFAULT_MAIN_KEY = 'main';
const VALID_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const INVALID_CHARS_RE = /[^a-z0-9_-]+/g;

export type ChatType = 'direct' | 'group' | 'channel';

export interface ParsedSessionKey {
  agentId: string;
  rest: string;
}

export function normalizeAgentId(value: string | undefined | null): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return DEFAULT_AGENT_ID;
  if (VALID_ID_RE.test(trimmed)) return trimmed.toLowerCase();
  return trimmed.toLowerCase().replace(INVALID_CHARS_RE, '-').replace(/^-+/, '').replace(/-+$/, '').slice(0, 64) || DEFAULT_AGENT_ID;
}

export function buildAgentMainSessionKey(agentId: string, mainKey?: string): string {
  const id = normalizeAgentId(agentId);
  const key = (mainKey ?? DEFAULT_MAIN_KEY).trim().toLowerCase() || DEFAULT_MAIN_KEY;
  return `agent:${id}:${key}`;
}

export function buildAgentPeerSessionKey(params: {
  agentId: string;
  channel: string;
  peerKind?: ChatType;
  peerId?: string | null;
  dmScope?: 'main' | 'per-peer' | 'per-channel-peer';
}): string {
  const agentId = normalizeAgentId(params.agentId);
  const channel = (params.channel ?? '').trim().toLowerCase() || 'unknown';
  const peerKind = params.peerKind ?? 'direct';
  const peerId = (params.peerId ?? '').trim().toLowerCase();

  if (peerKind === 'direct') {
    const dmScope = params.dmScope ?? 'per-peer';
    if (dmScope === 'per-channel-peer' && peerId) {
      return `agent:${agentId}:${channel}:direct:${peerId}`;
    }
    if (dmScope === 'per-peer' && peerId) {
      return `agent:${agentId}:direct:${peerId}`;
    }
    return buildAgentMainSessionKey(agentId);
  }

  const pid = peerId || 'unknown';
  return `agent:${agentId}:${channel}:${peerKind}:${pid}`;
}

export function parseSessionKey(key: string): ParsedSessionKey | null {
  const trimmed = (key ?? '').trim().toLowerCase();
  if (!trimmed.startsWith('agent:')) return null;
  const parts = trimmed.split(':');
  if (parts.length < 2) return null;
  return {
    agentId: parts[1],
    rest: parts.slice(2).join(':'),
  };
}

export function resolveAgentIdFromSessionKey(sessionKey: string): string {
  const parsed = parseSessionKey(sessionKey);
  return parsed?.agentId ?? DEFAULT_AGENT_ID;
}
