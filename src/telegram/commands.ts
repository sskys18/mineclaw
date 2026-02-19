import type { Bot, Context } from 'grammy';
import { getConfig } from '../config/loader.js';
import { getSessionManager } from '../sessions/manager.js';
import { listAgents, resolveAgent } from '../agents/agent-scope.js';
import { buildAgentPeerSessionKey } from '../routing/session-key.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('tg-commands');

export function registerTelegramCommands(bot: Bot): void {
  bot.command('start', async (ctx) => {
    const name = ctx.from?.first_name || 'there';
    await ctx.reply(
      `Hi ${name}! I'm Mineclaw, your personal AI assistant.\n\n` +
      `Just send me a message to chat.\n\n` +
      `Commands:\n` +
      `/new - Start a new session\n` +
      `/model - Show/switch current model\n` +
      `/sessions - List recent sessions\n` +
      `/agent - Show current agent\n` +
      `/help - Show this help`,
    );
  });

  bot.command('new', async (ctx) => {
    const cfg = getConfig();
    const peerId = String(ctx.from?.id || '');
    const sessionKey = buildAgentPeerSessionKey({
      agentId: cfg.agents.default,
      channel: 'telegram',
      peerKind: ctx.chat.type === 'private' ? 'direct' : 'group',
      peerId,
      dmScope: cfg.session.dmScope as 'main' | 'per-peer' | 'per-channel-peer',
    });

    const mgr = getSessionManager();
    mgr.resetSession(sessionKey);
    await ctx.reply('Session cleared. Starting fresh!');
  });

  bot.command('model', async (ctx) => {
    const cfg = getConfig();
    const agent = resolveAgent(cfg);
    await ctx.reply(
      `Current agent: ${agent.displayName || agent.id}\n` +
      `Model: ${agent.model}\n` +
      `Fallbacks: ${agent.fallbackModels?.join(', ') || 'none'}`,
    );
  });

  bot.command('sessions', async (ctx) => {
    const mgr = getSessionManager();
    const sessions = mgr.listSessions().slice(0, 10);

    if (sessions.length === 0) {
      await ctx.reply('No sessions yet.');
      return;
    }

    const lines = sessions.map((s, i) =>
      `${i + 1}. ${s.title || s.key} (${s.messageCount} msgs, ${s.agentId})`,
    );
    await ctx.reply(`Recent sessions:\n${lines.join('\n')}`);
  });

  bot.command('agent', async (ctx) => {
    const cfg = getConfig();
    const agents = listAgents(cfg);

    if (agents.length === 0) {
      await ctx.reply('No agents configured.');
      return;
    }

    const lines = agents.map((a) =>
      `${a.id === cfg.agents.default ? '* ' : '  '}${a.id} - ${a.displayName || a.id} (${a.model})`,
    );
    await ctx.reply(`Agents:\n${lines.join('\n')}`);
  });

  bot.command('help', async (ctx) => {
    await ctx.reply(
      `Mineclaw commands:\n\n` +
      `/new - Start a new session\n` +
      `/model - Show current model\n` +
      `/sessions - List recent sessions\n` +
      `/agent - Show agents\n` +
      `/help - Show this help\n\n` +
      `Just send any message to chat with the AI.`,
    );
  });
}
