import { z } from 'zod';
import { tool } from 'ai';
import { getChannel } from '../channels/registry.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('tool:channel-send');

export const channelSendTool = tool({
  description: 'Send a message to a specific user or chat through a channel (e.g., Telegram).',
  parameters: z.object({
    channel: z.string().describe('Channel ID (e.g., "telegram")'),
    peerId: z.string().describe('Recipient peer ID (e.g., Telegram user ID or chat ID)'),
    message: z.string().describe('Message text to send'),
  }),
  execute: async ({ channel, peerId, message }) => {
    log.info({ channel, peerId, messageLen: message.length }, 'Sending channel message');

    const ch = getChannel(channel);
    if (!ch) {
      return { error: `Channel not found: ${channel}` };
    }

    if (!ch.isRunning()) {
      return { error: `Channel ${channel} is not running` };
    }

    try {
      await ch.sendMessage(peerId, message);
      return { sent: true, channel, peerId };
    } catch (err) {
      log.error({ err, channel, peerId }, 'Failed to send channel message');
      return { error: `Send failed: ${err instanceof Error ? err.message : String(err)}` };
    }
  },
});
