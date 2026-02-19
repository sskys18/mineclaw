import type { MineclawConfig, BindingConfig } from '../config/types.js';
import type { ChatType } from './session-key.js';
import { buildAgentMainSessionKey, buildAgentPeerSessionKey, normalizeAgentId } from './session-key.js';

export interface RoutePeer {
  kind: ChatType;
  id: string;
}

export interface ResolveRouteInput {
  config: MineclawConfig;
  channel: string;
  accountId?: string;
  peer?: RoutePeer | null;
}

export interface ResolvedRoute {
  agentId: string;
  sessionKey: string;
  mainSessionKey: string;
  matchedBy: 'binding.peer' | 'binding.channel' | 'default';
}

export function resolveRoute(input: ResolveRouteInput): ResolvedRoute {
  const channel = (input.channel ?? '').trim().toLowerCase();
  const peer = input.peer;
  const dmScope = input.config.session.dmScope === 'per-account-channel-peer'
    ? 'per-channel-peer' as const
    : (input.config.session.dmScope as 'main' | 'per-peer' | 'per-channel-peer') ?? 'per-peer';

  const bindings = input.config.routing.bindings.filter(
    (b) => b.match.channel.toLowerCase() === channel,
  );

  const choose = (agentId: string, matchedBy: ResolvedRoute['matchedBy']): ResolvedRoute => {
    const resolvedId = resolveExistingAgentId(input.config, agentId);
    const sessionKey = buildAgentPeerSessionKey({
      agentId: resolvedId,
      channel,
      peerKind: peer?.kind ?? 'direct',
      peerId: peer?.id,
      dmScope,
    });
    const mainSessionKey = buildAgentMainSessionKey(resolvedId);
    return { agentId: resolvedId, sessionKey, mainSessionKey, matchedBy };
  };

  // Match by peer
  if (peer) {
    const peerMatch = bindings.find((b) =>
      b.match.peer &&
      b.match.peer.kind === peer.kind &&
      b.match.peer.id.toLowerCase() === peer.id.toLowerCase(),
    );
    if (peerMatch) return choose(peerMatch.agentId, 'binding.peer');
  }

  // Match by channel only
  const channelMatch = bindings.find((b) => !b.match.peer);
  if (channelMatch) return choose(channelMatch.agentId, 'binding.channel');

  // Default
  const defaultId = input.config.agents.default || 'main';
  return choose(defaultId, 'default');
}

function resolveExistingAgentId(config: MineclawConfig, agentId: string): string {
  const normalized = normalizeAgentId(agentId);
  const found = config.agents.list.find((a) => normalizeAgentId(a.id) === normalized);
  if (found) return normalizeAgentId(found.id);
  return normalizeAgentId(config.agents.default || 'main');
}
