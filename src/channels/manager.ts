import type { ChannelPlugin } from './types.js';
import { listChannels } from './registry.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('channel-mgr');

export async function startAllChannels(): Promise<void> {
  const channels = listChannels();
  for (const channel of channels) {
    try {
      await channel.start();
      log.info({ id: channel.id }, 'Channel started');
    } catch (err) {
      log.error({ id: channel.id, err }, 'Failed to start channel');
    }
  }
}

export async function stopAllChannels(): Promise<void> {
  const channels = listChannels();
  for (const channel of channels) {
    try {
      await channel.stop();
      log.info({ id: channel.id }, 'Channel stopped');
    } catch (err) {
      log.error({ id: channel.id, err }, 'Failed to stop channel');
    }
  }
}
