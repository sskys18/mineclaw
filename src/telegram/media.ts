import type { Context } from 'grammy';
import type { TelegramAdapter } from './adapter.js';
import type { InboundMessage } from '../channels/types.js';
import { streamResponse } from './streaming.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('tg-media');

export async function handleMedia(
  ctx: Context,
  mediaType: string,
  adapter: TelegramAdapter,
): Promise<void> {
  const caption = ctx.message?.caption || '';
  const peerId = String(ctx.from?.id || '');

  // Build a text representation of the media message
  let text = caption;
  if (!text) {
    text = `[Sent a ${mediaType}]`;
  } else {
    text = `[${mediaType}] ${text}`;
  }

  const msg: InboundMessage = {
    channelId: 'telegram',
    peerId,
    peerName: ctx.from?.first_name || ctx.from?.username || 'Unknown',
    chatType: ctx.chat?.type === 'private' ? 'direct' : 'group',
    text,
    messageId: ctx.message?.message_id || 0,
    attachments: [],
  };

  // Extract file info
  if (mediaType === 'photo' && ctx.message?.photo) {
    const photo = ctx.message.photo[ctx.message.photo.length - 1]; // Largest size
    msg.attachments?.push({
      type: 'photo',
      fileId: photo.file_id,
    });
  } else if (mediaType === 'document' && ctx.message?.document) {
    msg.attachments?.push({
      type: 'document',
      fileId: ctx.message.document.file_id,
      name: ctx.message.document.file_name,
    });
  }

  log.info({ peer: peerId, mediaType }, 'Media message received');

  await streamResponse(ctx, msg, adapter);
}
