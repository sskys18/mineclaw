import { Bot, type Context } from 'grammy';
import type { ChannelPlugin, InboundMessage, SendOptions } from '../channels/types.js';
import { handleInboundMessage } from '../channels/message-handler.js';
import { getConfig } from '../config/loader.js';
import { registerTelegramCommands } from './commands.js';
import { streamResponse } from './streaming.js';
import { handleMedia } from './media.js';
import { resolveRoute } from '../routing/resolve-route.js';
import { runAgent } from '../agents/runner.js';
import { generateId } from '../shared/utils.js';
import { createSubLogger } from '../infra/logger.js';
import { eventBus } from '../gateway/event-stream.js';

const log = createSubLogger('telegram');

export class TelegramAdapter implements ChannelPlugin {
  readonly id = 'telegram';
  readonly displayName = 'Telegram';

  private bot: Bot | null = null;
  private running = false;

  async start(): Promise<void> {
    const cfg = getConfig();
    const token = cfg.telegram.token || process.env.TELEGRAM_BOT_TOKEN;

    if (!token) {
      log.warn('Telegram bot token not configured, skipping');
      return;
    }

    this.bot = new Bot(token);

    // Register commands
    registerTelegramCommands(this.bot);

    // Handle text messages
    this.bot.on('message:text', async (ctx) => {
      if (!this.isAllowed(ctx)) {
        log.warn({ userId: ctx.from?.id }, 'Unauthorized Telegram user');
        return;
      }

      const msg: InboundMessage = {
        channelId: 'telegram',
        peerId: String(ctx.from?.id || ''),
        peerName: ctx.from?.first_name || ctx.from?.username || 'Unknown',
        chatType: ctx.chat.type === 'private' ? 'direct' : 'group',
        text: ctx.message.text,
        messageId: ctx.message.message_id,
        threadId: ctx.message.message_thread_id?.toString(),
        raw: ctx,
      };

      // Use streaming response for Telegram
      await streamResponse(ctx, msg, this);
    });

    // Handle media messages
    this.bot.on('message:photo', (ctx) => this.handleMediaMessage(ctx, 'photo'));
    this.bot.on('message:document', (ctx) => this.handleMediaMessage(ctx, 'document'));

    // Log errors from grammY's internal polling loop
    this.bot.catch((err) => {
      log.error({ err: err.error, ctx: err.ctx?.chat?.id }, 'Telegram bot error');
    });

    // Start bot
    const webhookCfg = cfg.telegram.webhook;
    if (webhookCfg?.enabled && webhookCfg.url) {
      // Webhook mode - register webhook with Telegram API
      await this.bot.api.setWebhook(webhookCfg.url, {
        secret_token: webhookCfg.secretToken,
      });
      this.running = true;
      log.info({ url: webhookCfg.url }, 'Telegram webhook set');
    } else {
      // Verify token before starting (getMe is called by bot.start anyway)
      try {
        await this.bot.api.getMe();
      } catch (err) {
        log.error({ err }, 'Telegram bot token is invalid — skipping Telegram');
        this.bot = null;
        return;
      }

      // Clear any stale webhook before starting long polling
      try {
        await this.bot.api.deleteWebhook();
      } catch (err) {
        log.warn({ err }, 'Failed to clear webhook');
      }

      // Long polling (fire-and-forget, errors go to bot.catch)
      this.bot.start({
        onStart: () => {
          log.info('Telegram bot started (polling)');
        },
      });
      this.running = true;
    }
  }

  async stop(): Promise<void> {
    if (this.bot) {
      await this.bot.stop();
      this.running = false;
      log.info('Telegram bot stopped');
    }
  }

  isRunning(): boolean {
    return this.running;
  }

  async sendMessage(peerId: string, text: string, options?: SendOptions): Promise<void> {
    if (!this.bot) throw new Error('Telegram bot not started');

    const chatId = parseInt(peerId, 10) || peerId;
    const opts: Record<string, unknown> = {};

    if (options?.parseMode === 'markdown') opts.parse_mode = 'MarkdownV2';
    if (options?.parseMode === 'html') opts.parse_mode = 'HTML';
    if (options?.replyToMessageId) {
      opts.reply_parameters = { message_id: Number(options.replyToMessageId) };
    }

    // Split long messages (Telegram limit: 4096 chars)
    const chunks = splitMessage(text, 4096);
    for (const chunk of chunks) {
      await this.bot.api.sendMessage(chatId, chunk, opts);
    }
  }

  getBot(): Bot | null {
    return this.bot;
  }

  async handleWebhookUpdate(update: unknown): Promise<void> {
    if (!this.bot) throw new Error('Telegram bot not started');
    await this.bot.handleUpdate(update as Parameters<Bot['handleUpdate']>[0]);
  }

  private isAllowed(ctx: Context): boolean {
    const cfg = getConfig();
    const allowedUsers = cfg.telegram.allowedUsers;

    // If no allowlist configured, allow all
    if (!allowedUsers || allowedUsers.length === 0) return true;

    const userId = ctx.from?.id;
    const username = ctx.from?.username;

    return allowedUsers.some(
      (u) => u === userId || u === username || String(u) === String(userId),
    );
  }

  private async handleMediaMessage(ctx: Context, type: string): Promise<void> {
    if (!this.isAllowed(ctx)) return;
    await handleMedia(ctx, type, this);
  }
}

function splitMessage(text: string, maxLen: number): string[] {
  if (text.length <= maxLen) return [text];

  const chunks: string[] = [];
  let remaining = text;
  while (remaining.length > 0) {
    if (remaining.length <= maxLen) {
      chunks.push(remaining);
      break;
    }
    // Try to split at a newline
    let splitAt = remaining.lastIndexOf('\n', maxLen);
    if (splitAt < maxLen / 2) splitAt = maxLen;
    chunks.push(remaining.slice(0, splitAt));
    remaining = remaining.slice(splitAt);
  }
  return chunks;
}
