import type { EventFrame, ChatEvent, GatewaySocket } from './types.js';
import { TypedEventEmitter } from '../shared/events.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('events');

type EventStreamEvents = {
  'chat.event': [ChatEvent];
  'config.changed': [{ path: string; value: unknown }];
  'session.updated': [{ sessionKey: string }];
  'cron.fired': [{ jobId: string }];
  'channel.status': [{ channelId: string; status: string }];
};

export const eventBus = new TypedEventEmitter<EventStreamEvents>();

// Track connected WebSocket clients for broadcasting
const connectedClients = new Set<GatewaySocket>();

export function addClient(socket: GatewaySocket): void {
  connectedClients.add(socket);
}

export function removeClient(socket: GatewaySocket): void {
  connectedClients.delete(socket);
}

export function getClientCount(): number {
  return connectedClients.size;
}

let eventSeq = 0;

export function broadcastEvent(event: string, payload?: unknown): void {
  const frame: EventFrame = {
    type: 'event',
    event,
    payload,
    seq: ++eventSeq,
  };

  const data = JSON.stringify(frame);

  for (const client of connectedClients) {
    try {
      if (client.ws.readyState === 1 /* OPEN */) {
        client.ws.send(data);
      }
    } catch (err) {
      log.warn({ connId: client.ctx.connId, err }, 'Failed to send event to client');
    }
  }
}

export function sendEvent(socket: GatewaySocket, event: string, payload?: unknown): void {
  const frame: EventFrame = {
    type: 'event',
    event,
    payload,
    seq: ++eventSeq,
  };

  try {
    if (socket.ws.readyState === 1) {
      socket.ws.send(JSON.stringify(frame));
    }
  } catch (err) {
    log.warn({ connId: socket.ctx.connId, err }, 'Failed to send event');
  }
}

export function sendChatEvent(socket: GatewaySocket, chatEvent: ChatEvent): void {
  sendEvent(socket, 'chat', chatEvent);
  eventBus.emit('chat.event', chatEvent);
}
