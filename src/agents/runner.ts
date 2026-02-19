import { streamText, type CoreMessage } from 'ai';
import type { AgentRunOptions, AgentRunResult, ResolvedAgent } from './types.js';
import type { ChatEvent } from '../gateway/types.js';
import { resolveAgent } from './agent-scope.js';
import { selectModel } from './model-select.js';
import { enforceToolPolicy } from './tool-policy.js';
import { resolveSystemPrompt } from './bootstrap.js';
import { getConfig } from '../config/loader.js';
import { getSessionManager } from '../sessions/manager.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('runner');

// Active runs for abort support
const activeRuns = new Map<string, AbortController>();

export function abortRun(requestId: string): boolean {
  const controller = activeRuns.get(requestId);
  if (controller) {
    controller.abort();
    activeRuns.delete(requestId);
    return true;
  }
  return false;
}

export async function* runAgent(
  opts: AgentRunOptions,
): AsyncGenerator<ChatEvent> {
  const cfg = getConfig();
  const agentConfig = resolveAgent(cfg, opts.agentId);

  log.info({ agent: agentConfig.id, session: opts.sessionKey, requestId: opts.requestId }, 'Agent run started');

  // Resolve agent components
  const model = selectModel(agentConfig);
  const tools = enforceToolPolicy(agentConfig);
  const systemPrompt = resolveSystemPrompt(agentConfig);

  // Get session history
  const sessionMgr = getSessionManager();
  const history = sessionMgr.getHistory(opts.sessionKey);

  // Add user message to history
  const messages: CoreMessage[] = [
    ...history,
    { role: 'user', content: opts.message },
  ];

  // Yield START event
  yield {
    type: 'start',
    sessionKey: opts.sessionKey,
    requestId: opts.requestId,
    model: agentConfig.model,
    agentId: agentConfig.id,
  };

  // Set up abort controller
  const abortController = new AbortController();
  if (opts.signal) {
    opts.signal.addEventListener('abort', () => abortController.abort());
  }
  activeRuns.set(opts.requestId, abortController);

  try {
    const result = streamText({
      model,
      system: systemPrompt,
      messages,
      tools,
      maxSteps: agentConfig.maxSteps || 10,
      temperature: agentConfig.temperature,
      maxTokens: agentConfig.maxTokens,
      abortSignal: abortController.signal,
    });

    let fullText = '';

    for await (const part of result.fullStream) {
      if (abortController.signal.aborted) break;

      const p = part as { type: string; [k: string]: unknown };
      switch (p.type) {
        case 'text-delta':
          fullText += p.textDelta as string;
          yield {
            type: 'chunk',
            sessionKey: opts.sessionKey,
            requestId: opts.requestId,
            delta: p.textDelta as string,
          };
          break;

        case 'tool-call':
          yield {
            type: 'tool-call',
            sessionKey: opts.sessionKey,
            requestId: opts.requestId,
            toolCallId: p.toolCallId as string,
            toolName: p.toolName as string,
            args: p.args,
          };
          break;

        case 'tool-result':
          yield {
            type: 'tool-result',
            sessionKey: opts.sessionKey,
            requestId: opts.requestId,
            toolCallId: p.toolCallId as string,
            toolName: p.toolName as string,
            result: p.result,
          };
          break;

        case 'step-finish':
        case 'finish':
          break;
      }
    }

    // Get final usage
    const usage = await result.usage;
    const finishReason = await result.finishReason;

    // Save to session history
    sessionMgr.appendMessage(opts.sessionKey, { role: 'user', content: opts.message });
    if (fullText) {
      sessionMgr.appendMessage(opts.sessionKey, { role: 'assistant', content: fullText });
    }

    // Yield COMPLETE event
    yield {
      type: 'complete',
      sessionKey: opts.sessionKey,
      requestId: opts.requestId,
      usage: usage ? {
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        totalTokens: usage.totalTokens,
      } : undefined,
      finishReason,
    };

    log.info({
      agent: agentConfig.id,
      session: opts.sessionKey,
      tokens: usage?.totalTokens,
      finishReason,
    }, 'Agent run completed');
  } catch (err) {
    if (abortController.signal.aborted) {
      yield {
        type: 'complete',
        sessionKey: opts.sessionKey,
        requestId: opts.requestId,
        finishReason: 'abort',
      };
    } else {
      log.error({ err, agent: agentConfig.id }, 'Agent run failed');
      yield {
        type: 'error',
        sessionKey: opts.sessionKey,
        requestId: opts.requestId,
        error: { code: 'AGENT_ERROR', message: err instanceof Error ? err.message : String(err) },
      };
    }
  } finally {
    activeRuns.delete(opts.requestId);
  }
}
