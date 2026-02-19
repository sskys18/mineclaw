import type { InboundMessage } from './types.js';
import type { ChatEvent } from '../gateway/types.js';
import { resolveRoute, type RoutePeer } from '../routing/resolve-route.js';
import { runAgent } from '../agents/runner.js';
import { getConfig } from '../config/loader.js';
import { getChannel } from './registry.js';
import { generateId } from '../shared/utils.js';
import { createSubLogger } from '../infra/logger.js';
import { eventBus } from '../gateway/event-stream.js';

const log = createSubLogger('msg-handler');

export async function handleInboundMessage(msg: InboundMessage): Promise<void> {
  const cfg = getConfig();

  // Resolve route → agent + session
  const peer: RoutePeer = { kind: msg.chatType, id: msg.peerId };
  const route = resolveRoute({
    config: cfg,
    channel: msg.channelId,
    peer,
  });

  const requestId = generateId(12);

  log.info({
    channel: msg.channelId,
    peer: msg.peerId,
    agent: route.agentId,
    session: route.sessionKey,
  }, 'Routing inbound message');

  // Collect streamed response
  let fullText = '';
  const events: ChatEvent[] = [];

  try {
    for await (const event of runAgent({
      sessionKey: route.sessionKey,
      agentId: route.agentId,
      message: msg.text,
      requestId,
    })) {
      events.push(event);
      eventBus.emit('chat.event', event);

      if (event.type === 'chunk' && event.delta) {
        fullText += event.delta;
      }
    }
  } catch (err) {
    log.error({ err, channel: msg.channelId }, 'Agent run failed for inbound message');
    fullText = 'Sorry, I encountered an error processing your message.';
  }

  // Send response back through the channel
  if (fullText) {
    const channel = getChannel(msg.channelId);
    if (channel) {
      try {
        await channel.sendMessage(msg.peerId, fullText, {
          replyToMessageId: msg.messageId,
        });
      } catch (err) {
        log.error({ err, channel: msg.channelId }, 'Failed to send response');
      }
    }
  }
}
