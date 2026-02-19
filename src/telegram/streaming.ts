import type { Context } from 'grammy';
import type { InboundMessage } from '../channels/types.js';
import type { TelegramAdapter } from './adapter.js';
import { resolveRoute } from '../routing/resolve-route.js';
import { runAgent } from '../agents/runner.js';
import { getConfig } from '../config/loader.js';
import { generateId } from '../shared/utils.js';
import { eventBus } from '../gateway/event-stream.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('tg-stream');

// Telegram editMessageText streaming - follows OpenClaw's draft-stream pattern
// Accumulate text, periodically edit the message to show progress

const EDIT_INTERVAL_MS = 1500;
const MIN_EDIT_DELTA = 20; // minimum chars before editing

export async function streamResponse(
  ctx: Context,
  msg: InboundMessage,
  adapter: TelegramAdapter,
): Promise<void> {
  const cfg = getConfig();

  const route = resolveRoute({
    config: cfg,
    channel: 'telegram',
    peer: { kind: msg.chatType, id: msg.peerId },
  });

  const requestId = generateId(12);
  let fullText = '';
  let sentMessageId: number | null = null;
  let lastEditText = '';
  let lastEditTime = 0;
  let editTimer: ReturnType<typeof setTimeout> | null = null;
  let completed = false;

  const editMessage = async () => {
    if (!sentMessageId || !fullText || fullText === lastEditText) return;
    try {
      // Truncate for Telegram's 4096 char limit
      const text = fullText.length > 4000 ? fullText.slice(0, 4000) + '...' : fullText;
      await ctx.api.editMessageText(ctx.chat!.id, sentMessageId, text);
      lastEditText = fullText;
      lastEditTime = Date.now();
    } catch (err) {
      // Telegram may reject edits if text hasn't changed or rate limited
      log.debug({ err }, 'Edit message failed (likely unchanged or rate limited)');
    }
  };

  const scheduleEdit = () => {
    if (editTimer || completed) return;
    const elapsed = Date.now() - lastEditTime;
    const delay = Math.max(0, EDIT_INTERVAL_MS - elapsed);
    editTimer = setTimeout(async () => {
      editTimer = null;
      await editMessage();
      if (!completed) scheduleEdit();
    }, delay);
  };

  try {
    // Send initial "thinking" message
    const sent = await ctx.reply('...');
    sentMessageId = sent.message_id;

    for await (const event of runAgent({
      sessionKey: route.sessionKey,
      agentId: route.agentId,
      message: msg.text,
      requestId,
    })) {
      eventBus.emit('chat.event', event);

      switch (event.type) {
        case 'chunk':
          if (event.delta) {
            fullText += event.delta;
            if (fullText.length - lastEditText.length >= MIN_EDIT_DELTA) {
              scheduleEdit();
            }
          }
          break;

        case 'tool-call':
          // Show tool usage
          fullText += `\n[Using ${event.toolName}...]\n`;
          scheduleEdit();
          break;

        case 'tool-result':
          // Remove the "[Using tool...]" indicator on next text delta
          break;

        case 'complete':
          completed = true;
          if (editTimer) {
            clearTimeout(editTimer);
            editTimer = null;
          }
          break;

        case 'error':
          completed = true;
          fullText = fullText || `Error: ${event.error?.message || 'Unknown error'}`;
          break;
      }
    }

    // Final edit with complete text
    if (sentMessageId && fullText) {
      if (fullText !== lastEditText) {
        await editMessage();
      }
    } else if (sentMessageId && !fullText) {
      await ctx.api.editMessageText(ctx.chat!.id, sentMessageId, 'No response generated.');
    }
  } catch (err) {
    log.error({ err, peer: msg.peerId }, 'Streaming response failed');
    if (sentMessageId) {
      try {
        await ctx.api.editMessageText(
          ctx.chat!.id,
          sentMessageId,
          'Sorry, something went wrong.',
        );
      } catch {
        // Best effort
      }
    }
  } finally {
    if (editTimer) clearTimeout(editTimer);
  }
}
