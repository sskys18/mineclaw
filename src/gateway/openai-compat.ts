import { Router, type Request, type Response } from 'express';
import { runAgent } from '../agents/runner.js';
import { resolveAgent } from '../agents/agent-scope.js';
import { getConfig } from '../config/loader.js';
import { listProviders } from '../providers/registry.js';
import { fetchModelsForProvider } from '../providers/fetch-models.js';
import { buildAgentMainSessionKey } from '../routing/session-key.js';
import { generateId } from '../shared/utils.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('openai-compat');

export function createOpenAICompatRouter(): Router {
  const router = Router();

  // POST /v1/chat/completions
  router.post('/v1/chat/completions', async (req: Request, res: Response) => {
    const { model, messages, stream = false, temperature, max_tokens } = req.body;

    const cfg = getConfig();
    const agentConfig = resolveAgent(cfg);
    const sessionKey = buildAgentMainSessionKey('main', 'openai-compat');
    const requestId = generateId(12);

    // Extract the last user message
    const lastUserMsg = [...messages].reverse().find((m: { role: string }) => m.role === 'user');
    if (!lastUserMsg) {
      res.status(400).json({ error: { message: 'No user message found' } });
      return;
    }

    const userMessage = typeof lastUserMsg.content === 'string'
      ? lastUserMsg.content
      : JSON.stringify(lastUserMsg.content);

    if (stream) {
      // SSE streaming
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      const id = `chatcmpl-${requestId}`;
      const created = Math.floor(Date.now() / 1000);

      try {
        for await (const event of runAgent({ sessionKey, message: userMessage, requestId })) {
          if (event.type === 'chunk' && event.delta) {
            const chunk = {
              id,
              object: 'chat.completion.chunk',
              created,
              model: model || agentConfig.model,
              choices: [{
                index: 0,
                delta: { content: event.delta },
                finish_reason: null,
              }],
            };
            res.write(`data: ${JSON.stringify(chunk)}\n\n`);
          } else if (event.type === 'complete') {
            const chunk = {
              id,
              object: 'chat.completion.chunk',
              created,
              model: model || agentConfig.model,
              choices: [{
                index: 0,
                delta: {},
                finish_reason: event.finishReason === 'stop' ? 'stop' : 'stop',
              }],
            };
            res.write(`data: ${JSON.stringify(chunk)}\n\n`);
            res.write('data: [DONE]\n\n');
          }
        }
      } catch (err) {
        log.error({ err }, 'OpenAI-compat stream error');
      }

      res.end();
    } else {
      // Non-streaming
      let fullText = '';
      let usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

      try {
        for await (const event of runAgent({ sessionKey, message: userMessage, requestId })) {
          if (event.type === 'chunk' && event.delta) {
            fullText += event.delta;
          } else if (event.type === 'complete' && event.usage) {
            usage = event.usage;
          }
        }

        res.json({
          id: `chatcmpl-${requestId}`,
          object: 'chat.completion',
          created: Math.floor(Date.now() / 1000),
          model: model || agentConfig.model,
          choices: [{
            index: 0,
            message: { role: 'assistant', content: fullText },
            finish_reason: 'stop',
          }],
          usage: {
            prompt_tokens: usage.promptTokens,
            completion_tokens: usage.completionTokens,
            total_tokens: usage.totalTokens,
          },
        });
      } catch (err) {
        log.error({ err }, 'OpenAI-compat error');
        res.status(500).json({
          error: { message: err instanceof Error ? err.message : 'Internal error' },
        });
      }
    }
  });

  // GET /v1/models — live fetch, namespaced as provider:modelId
  router.get('/v1/models', async (_req: Request, res: Response) => {
    try {
      const entries = listProviders();
      const results = await Promise.all(entries.map(fetchModelsForProvider));
      const data = results.flatMap((r) =>
        r.models.map((m) => ({
          id: `${r.providerId}:${m.id}`,
          object: 'model' as const,
          created: m.created ?? 0,
          owned_by: r.providerId,
        })),
      );
      res.json({ object: 'list', data });
    } catch (err) {
      log.error({ err }, 'Failed to list models');
      res.status(500).json({ error: { message: 'Failed to fetch models' } });
    }
  });

  return router;
}
