import type { RequestFrame, ResponseFrame, ConnectionContext, RpcHandler } from './types.js';
import { RpcError, toErrorShape } from '../shared/errors.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('rpc');

const handlers = new Map<string, RpcHandler>();

export function registerMethod(method: string, handler: RpcHandler): void {
  if (handlers.has(method)) {
    log.warn({ method }, 'Overwriting existing RPC method');
  }
  handlers.set(method, handler);
}

export function registerMethods(methods: Record<string, RpcHandler>): void {
  for (const [method, handler] of Object.entries(methods)) {
    registerMethod(method, handler);
  }
}

export function listMethods(): string[] {
  return [...handlers.keys()].sort();
}

export function hasMethod(method: string): boolean {
  return handlers.has(method);
}

export async function dispatchRpc(
  frame: RequestFrame,
  ctx: ConnectionContext,
): Promise<ResponseFrame> {
  const handler = handlers.get(frame.method);

  if (!handler) {
    log.warn({ method: frame.method, connId: ctx.connId }, 'Unknown RPC method');
    return {
      type: 'res',
      id: frame.id,
      ok: false,
      error: {
        code: 'METHOD_NOT_FOUND',
        message: `Unknown method: ${frame.method}`,
      },
    };
  }

  try {
    const startMs = Date.now();
    const result = await handler(frame.params, ctx);
    const elapsed = Date.now() - startMs;

    log.debug({ method: frame.method, elapsed, connId: ctx.connId }, 'RPC call completed');

    return {
      type: 'res',
      id: frame.id,
      ok: true,
      payload: result,
    };
  } catch (err) {
    log.error({ method: frame.method, err, connId: ctx.connId }, 'RPC call failed');

    return {
      type: 'res',
      id: frame.id,
      ok: false,
      error: toErrorShape(err),
    };
  }
}
