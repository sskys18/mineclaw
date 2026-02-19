import { Router, type Request, type Response, type NextFunction } from 'express';
import { authenticateRequest } from './auth.js';
import { getConfig } from '../config/loader.js';
import { AuthError } from '../shared/errors.js';
import { createSubLogger } from '../infra/logger.js';
import { version } from '../version.js';

const log = createSubLogger('http');

export function createHttpRouter(): Router {
  const router = Router();

  // Health endpoint (no auth required)
  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      version,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  });

  // Auth middleware for all other routes
  router.use((req: Request, res: Response, next: NextFunction) => {
    try {
      authenticateRequest(req);
      next();
    } catch (err) {
      if (err instanceof AuthError) {
        res.status(401).json({ error: { code: 'AUTH_ERROR', message: err.message } });
        return;
      }
      next(err);
    }
  });

  // Status
  router.get('/status', (_req, res) => {
    res.json({
      version,
      uptime: process.uptime(),
      memory: process.memoryUsage(),
    });
  });

  // Config
  router.get('/config', (_req, res) => {
    const cfg = getConfig();
    // Redact secrets
    const redacted = JSON.parse(JSON.stringify(cfg));
    if (redacted.gateway?.token) redacted.gateway.token = '***';
    if (redacted.telegram?.token) redacted.telegram.token = '***';
    for (const p of redacted.providers || []) {
      if (p.profile?.apiKey) p.profile.apiKey = '***';
    }
    res.json(redacted);
  });

  return router;
}
