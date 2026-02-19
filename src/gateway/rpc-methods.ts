import type { RpcHandler, ConnectionContext, GatewaySocket, ChatEvent } from './types.js';
import { getConfig, reloadConfig } from '../config/loader.js';
import { listMethods } from './rpc-router.js';
import { getClientCount } from './event-stream.js';
import { runAgent, abortRun } from '../agents/runner.js';
import { resolveAgent, listAgents } from '../agents/agent-scope.js';
import { getSessionManager } from '../sessions/manager.js';
import { listProviders } from '../providers/registry.js';
import { buildAgentMainSessionKey } from '../routing/session-key.js';
import { getChannelStatuses } from '../channels/registry.js';
import { listSkills } from '../skills/loader.js';
import { listScheduledJobs, runJobNow } from '../cron/service.js';
import { getRecentRuns } from '../cron/store.js';
import { requestPairing, approvePairing, revokePairing, loadPairedDevices, listPendingRequests } from '../auth/pairing.js';
import { createSubLogger, auditLog } from '../infra/logger.js';
import { generateId } from '../shared/utils.js';
import { version } from '../version.js';

const log = createSubLogger('rpc-methods');

// Socket registry so chat methods can stream events back to the caller
const socketByConnId = new Map<string, GatewaySocket>();

export function registerSocket(socket: GatewaySocket): void {
  socketByConnId.set(socket.ctx.connId, socket);
}

export function unregisterSocket(connId: string): void {
  socketByConnId.delete(connId);
}

export function getFoundationMethods(): Record<string, RpcHandler> {
  return {
    // --- Foundation ---
    'health': async () => ({
      status: 'ok',
      version,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      connections: getClientCount(),
    }),

    'status': async () => ({
      version,
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      connections: getClientCount(),
      methods: listMethods(),
    }),

    'config.get': async (params: unknown) => {
      const { path } = (params || {}) as { path?: string };
      const cfg = getConfig();
      if (!path) return cfg;
      const parts = path.split('.');
      let current: unknown = cfg;
      for (const part of parts) {
        if (current == null || typeof current !== 'object') return null;
        current = (current as Record<string, unknown>)[part];
      }
      return current;
    },

    'config.set': async (params: unknown, ctx: ConnectionContext) => {
      const { path, value } = (params || {}) as { path: string; value: unknown };
      if (!path) throw new Error('path required');
      log.info({ path, actor: ctx.connId }, 'Config set via RPC');
      auditLog({ event: 'config.set', details: { path, actor: ctx.connId } });
      return { ok: true };
    },

    'config.reload': async () => {
      const cfg = reloadConfig();
      return { ok: true, agents: cfg.agents.list.length };
    },

    'methods.list': async () => ({ methods: listMethods() }),

    'logs.tail': async (params: unknown) => {
      const { lines = 50 } = (params || {}) as { lines?: number };
      return { lines: [], count: 0 };
    },

    // --- Chat ---
    'chat.send': async (params: unknown, ctx: ConnectionContext) => {
      const { message, agentId, sessionKey: explicitSessionKey } = (params || {}) as {
        message: string;
        agentId?: string;
        sessionKey?: string;
      };
      if (!message) throw new Error('message required');

      const cfg = getConfig();
      const resolvedAgentId = agentId || cfg.agents.default || 'main';
      const sessionKey = explicitSessionKey || buildAgentMainSessionKey(resolvedAgentId);
      const requestId = generateId(12);

      // Stream events to the calling WebSocket
      const socket = socketByConnId.get(ctx.connId);

      // Run agent asynchronously, streaming events
      (async () => {
        try {
          for await (const event of runAgent({ sessionKey, agentId: resolvedAgentId, message, requestId })) {
            if (socket && socket.ws.readyState === 1) {
              socket.ws.send(JSON.stringify({
                type: 'event',
                event: 'chat',
                payload: event,
              }));
            }
          }
        } catch (err) {
          log.error({ err, requestId }, 'Chat stream error');
        }
      })();

      return { requestId, sessionKey, agentId: resolvedAgentId };
    },

    'chat.abort': async (params: unknown) => {
      const { requestId } = (params || {}) as { requestId: string };
      if (!requestId) throw new Error('requestId required');
      const aborted = abortRun(requestId);
      return { aborted };
    },

    'chat.history': async (params: unknown) => {
      const { sessionKey, count } = (params || {}) as { sessionKey: string; count?: number };
      if (!sessionKey) throw new Error('sessionKey required');
      const mgr = getSessionManager();
      const messages = mgr.getHistory(sessionKey);
      const limited = count ? messages.slice(-count) : messages;
      return { messages: limited, total: messages.length };
    },

    // --- Sessions ---
    'sessions.list': async () => {
      const mgr = getSessionManager();
      return { sessions: mgr.listSessions() };
    },

    'sessions.preview': async (params: unknown) => {
      const { sessionKey, count = 5 } = (params || {}) as { sessionKey: string; count?: number };
      if (!sessionKey) throw new Error('sessionKey required');
      const mgr = getSessionManager();
      return { messages: mgr.getSessionPreview(sessionKey, count) };
    },

    'sessions.patch': async (params: unknown) => {
      const { sessionKey, title } = (params || {}) as { sessionKey: string; title?: string };
      if (!sessionKey) throw new Error('sessionKey required');
      const mgr = getSessionManager();
      mgr.patchSession(sessionKey, { title });
      return { ok: true };
    },

    'sessions.reset': async (params: unknown) => {
      const { sessionKey } = (params || {}) as { sessionKey: string };
      if (!sessionKey) throw new Error('sessionKey required');
      const mgr = getSessionManager();
      mgr.resetSession(sessionKey);
      return { ok: true };
    },

    // --- Agents ---
    'agent': async (params: unknown) => {
      const { agentId } = (params || {}) as { agentId?: string };
      const cfg = getConfig();
      const agent = resolveAgent(cfg, agentId);
      return agent;
    },

    'agent.list': async () => {
      const cfg = getConfig();
      return { agents: listAgents(cfg).map((a) => ({ id: a.id, displayName: a.displayName, model: a.model })) };
    },

    // --- Models ---
    'models.list': async () => {
      const providers = listProviders();
      return {
        providers: providers.map((p) => ({
          id: p.config.id,
          type: p.config.type,
          models: p.config.models || [],
        })),
      };
    },

    // --- Channels ---
    'channels.status': async () => {
      return { channels: getChannelStatuses() };
    },

    // --- Skills ---
    'skills.list': async () => {
      const skills = listSkills();
      return {
        skills: skills.map((s) => ({
          id: s.id,
          name: s.name,
          description: s.description,
          triggers: s.triggers,
        })),
      };
    },

    // --- Cron ---
    'cron.list': async () => {
      const cfg = getConfig();
      const scheduled = listScheduledJobs();
      return {
        jobs: cfg.cron.jobs.map((j) => ({
          ...j,
          scheduled: scheduled.find((s) => s.id === j.id)?.scheduled ?? false,
        })),
      };
    },

    'cron.run': async (params: unknown) => {
      const { jobId } = (params || {}) as { jobId: string };
      if (!jobId) throw new Error('jobId required');
      await runJobNow(jobId);
      return { ok: true };
    },

    'cron.history': async (params: unknown) => {
      const { jobId, limit = 10 } = (params || {}) as { jobId: string; limit?: number };
      if (!jobId) throw new Error('jobId required');
      const runs = getRecentRuns(jobId, limit);
      return { runs };
    },

    // --- Device Pairing ---
    'device.pair.request': async (params: unknown) => {
      const { deviceId, publicKey, displayName } = (params || {}) as {
        deviceId: string;
        publicKey: string;
        displayName: string;
      };
      if (!deviceId || !publicKey) throw new Error('deviceId and publicKey required');
      const requestId = requestPairing({ deviceId, publicKey, displayName: displayName || 'Unknown' });
      return { requestId };
    },

    'device.pair.approve': async (params: unknown) => {
      const { requestId, role } = (params || {}) as { requestId: string; role?: 'operator' | 'node' };
      if (!requestId) throw new Error('requestId required');
      const device = approvePairing(requestId, role);
      return { device };
    },

    'device.pair.list': async () => {
      const devices = loadPairedDevices();
      const pending = listPendingRequests();
      return { devices, pending };
    },

    'device.pair.revoke': async (params: unknown) => {
      const { deviceId } = (params || {}) as { deviceId: string };
      if (!deviceId) throw new Error('deviceId required');
      const revoked = revokePairing(deviceId);
      return { revoked };
    },
  };
}
