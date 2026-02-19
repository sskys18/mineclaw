import type { ChannelPlugin, ChannelStatus } from './types.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('channels');

const channels = new Map<string, ChannelPlugin>();

export function registerChannel(plugin: ChannelPlugin): void {
  channels.set(plugin.id, plugin);
  log.info({ id: plugin.id, name: plugin.displayName }, 'Channel registered');
}

export function getChannel(id: string): ChannelPlugin | undefined {
  return channels.get(id);
}

export function listChannels(): ChannelPlugin[] {
  return [...channels.values()];
}

export function getChannelStatuses(): ChannelStatus[] {
  return listChannels().map((ch) => ({
    id: ch.id,
    displayName: ch.displayName,
    running: ch.isRunning(),
  }));
}
