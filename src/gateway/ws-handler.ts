import type { WebSocket } from 'ws';
import type { IncomingMessage } from 'node:http';
import type { RequestFrame, GatewaySocket, HelloOk } from './types.js';
import { generateId } from '../shared/utils.js';
import { authenticateToken, extractTokenFromRequest } from './auth.js';
import { dispatchRpc, listMethods } from './rpc-router.js';
import { addClient, removeClient, sendEvent } from './event-stream.js';
import { registerSocket, unregisterSocket } from './rpc-methods.js';
import { getConfig } from '../config/loader.js';
import { checkRateLimit, recordAuthFailure, resetAuthFailures, isBanned } from '../auth/rate-limiter.js';
import { createSubLogger } from '../infra/logger.js';
import { version } from '../version.js';

const log = createSubLogger('ws');

const PROTOCOL_VERSION = 1;
const GATEWAY_EVENTS = ['chat', 'config.changed', 'session.updated', 'cron.fired', 'channel.status', 'tick', 'shutdown'];

export function handleWebSocketConnection(ws: WebSocket, req: IncomingMessage): void {
  const connId = generateId(12);
  const cfg = getConfig();

  const socket: GatewaySocket = {
    ws,
    ctx: {
      connId,
      authenticated: false,
    },
    alive: true,
  };

  const ip = req.socket.remoteAddress || 'unknown';
  log.info({ connId, ip }, 'WebSocket connection opened');

  // Rate-limit / ban check on connect
  if (isBanned(ip)) {
    log.warn({ connId, ip }, 'Banned IP attempted WS connect');
    ws.close(4029, 'Too many requests');
    return;
  }
  if (!checkRateLimit(ip, 'ws', cfg.rateLimit)) {
    log.warn({ connId, ip }, 'WS rate limit exceeded');
    ws.close(4029, 'Too many requests');
    return;
  }

  // Authenticate from request (token in header or query)
  try {
    const token = extractTokenFromRequest(req);
    const auth = authenticateToken(token);
    socket.ctx.authenticated = auth.authenticated;
    socket.ctx.role = auth.role;
  } catch {
    // Will require explicit hello with auth
  }

  // Send hello-ok immediately if authenticated, or wait for connect frame
  if (socket.ctx.authenticated) {
    sendHelloOk(socket, cfg);
    addClient(socket);
    registerSocket(socket);
  }

  ws.on('message', async (data: Buffer) => {
    try {
      const raw = data.toString('utf-8');
      const frame = JSON.parse(raw);

      if (!frame || typeof frame !== 'object') {
        ws.send(JSON.stringify({ type: 'res', id: '0', ok: false, error: { code: 'INVALID_FRAME', message: 'Invalid frame' } }));
        return;
      }

      // Handle connect/hello frame
      if (frame.type === 'connect' || frame.method === 'connect') {
        const token = frame.auth?.token || frame.params?.auth?.token;
        try {
          const auth = authenticateToken(token);
          socket.ctx.authenticated = auth.authenticated;
          socket.ctx.role = auth.role;
          if (frame.client || frame.params?.client) {
            const client = frame.client || frame.params?.client;
            socket.ctx.clientInfo = {
              displayName: client.displayName,
              version: client.version,
              platform: client.platform,
            };
          }
          sendHelloOk(socket, cfg);
          addClient(socket);
          registerSocket(socket);
          resetAuthFailures(ip);
        } catch (err) {
          recordAuthFailure(ip, cfg.rateLimit);
          ws.send(JSON.stringify({
            type: 'res',
            id: frame.id || '0',
            ok: false,
            error: { code: 'AUTH_ERROR', message: 'Authentication failed' },
          }));
          ws.close(4001, 'Authentication failed');
        }
        return;
      }

      // Require authentication for all RPC calls
      if (!socket.ctx.authenticated) {
        ws.send(JSON.stringify({
          type: 'res',
          id: frame.id || '0',
          ok: false,
          error: { code: 'AUTH_ERROR', message: 'Not authenticated. Send connect frame first.' },
        }));
        return;
      }

      // Handle RPC request frames
      if (frame.type === 'req' && frame.method && frame.id) {
        const reqFrame: RequestFrame = {
          type: 'req',
          id: frame.id,
          method: frame.method,
          params: frame.params,
        };
        const response = await dispatchRpc(reqFrame, socket.ctx);
        ws.send(JSON.stringify(response));
        return;
      }

      // Handle pong for keep-alive
      if (frame.type === 'pong') {
        socket.alive = true;
        return;
      }

      ws.send(JSON.stringify({
        type: 'res',
        id: frame.id || '0',
        ok: false,
        error: { code: 'INVALID_FRAME', message: 'Unrecognized frame type' },
      }));
    } catch (err) {
      log.error({ connId, err }, 'Error processing WebSocket message');
      ws.send(JSON.stringify({
        type: 'res',
        id: '0',
        ok: false,
        error: { code: 'INTERNAL_ERROR', message: 'Internal error' },
      }));
    }
  });

  ws.on('close', (code, reason) => {
    log.info({ connId, code, reason: reason?.toString() }, 'WebSocket connection closed');
    removeClient(socket);
    unregisterSocket(connId);
  });

  ws.on('error', (err) => {
    log.error({ connId, err }, 'WebSocket error');
    removeClient(socket);
    unregisterSocket(connId);
  });

  ws.on('pong', () => {
    socket.alive = true;
  });
}

function sendHelloOk(socket: GatewaySocket, cfg: ReturnType<typeof getConfig>): void {
  const hello: HelloOk = {
    type: 'hello-ok',
    protocol: PROTOCOL_VERSION,
    server: {
      version,
      connId: socket.ctx.connId,
    },
    features: {
      methods: listMethods(),
      events: GATEWAY_EVENTS,
    },
    policy: {
      maxPayload: cfg.gateway.maxPayload,
      tickIntervalMs: cfg.gateway.tickIntervalMs,
    },
  };

  socket.ws.send(JSON.stringify(hello));
}

// Keep-alive ping/pong
export function startHeartbeat(clients: Set<GatewaySocket>, intervalMs: number): NodeJS.Timeout {
  return setInterval(() => {
    for (const client of clients) {
      if (!client.alive) {
        log.debug({ connId: client.ctx.connId }, 'Terminating unresponsive connection');
        client.ws.terminate();
        clients.delete(client);
        continue;
      }
      client.alive = false;
      client.ws.ping();
    }
  }, intervalMs);
}
