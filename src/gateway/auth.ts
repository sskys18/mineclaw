import type { IncomingMessage } from 'node:http';
import { getConfig } from '../config/loader.js';
import { AuthError } from '../shared/errors.js';
import { createSubLogger, auditLog } from '../infra/logger.js';

const log = createSubLogger('auth');

// Simple token-based auth for Phase 1 (device auth added in Phase 5)
export function authenticateToken(token: string | undefined): { authenticated: boolean; role: 'operator' | 'node' } {
  const cfg = getConfig();
  const expectedToken = cfg.gateway.token || process.env.MINECLAW_TOKEN;

  if (!expectedToken) {
    // No token configured = open access (local dev)
    return { authenticated: true, role: 'operator' };
  }

  if (!token) {
    throw new AuthError('Token required');
  }

  if (token !== expectedToken) {
    auditLog({ event: 'auth_failure', details: { reason: 'invalid_token' } });
    throw new AuthError('Invalid token');
  }

  return { authenticated: true, role: 'operator' };
}

export function extractTokenFromRequest(req: IncomingMessage): string | undefined {
  // Check Authorization header
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice(7);
  }

  // Check query parameter
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const tokenParam = url.searchParams.get('token');
  if (tokenParam) return tokenParam;

  return undefined;
}

export function authenticateRequest(req: IncomingMessage): { authenticated: boolean; role: 'operator' | 'node' } {
  const token = extractTokenFromRequest(req);
  return authenticateToken(token);
}

export function requireAuth(req: IncomingMessage): void {
  const result = authenticateRequest(req);
  if (!result.authenticated) {
    throw new AuthError('Authentication required');
  }
}
