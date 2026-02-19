import { Router, type Request, type Response, type NextFunction } from 'express';
import { authenticateRequest } from './auth.js';
import { getConfig } from '../config/loader.js';
import { AuthError } from '../shared/errors.js';
import { checkRateLimit, recordAuthFailure, isBanned } from '../auth/rate-limiter.js';
import { getChannel } from '../channels/registry.js';
import type { TelegramAdapter } from '../telegram/adapter.js';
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

  // Telegram webhook endpoint (uses Telegram's own secret token, not gateway auth)
  router.post('/telegram/webhook', (req: Request, res: Response) => {
    const cfg = getConfig();
    const secretToken = cfg.telegram.webhook?.secretToken;
    const headerToken = req.headers['x-telegram-bot-api-secret-token'];
    if (secretToken && headerToken !== secretToken) {
      res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Invalid secret token' } });
      return;
    }
    const adapter = getChannel('telegram') as TelegramAdapter | undefined;
    if (!adapter || !adapter.isRunning()) {
      res.status(503).json({ error: { code: 'UNAVAILABLE', message: 'Telegram adapter not running' } });
      return;
    }
    adapter.handleWebhookUpdate(req.body).then(() => {
      res.json({ ok: true });
    }).catch((err) => {
      log.error({ err }, 'Telegram webhook error');
      res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Webhook processing failed' } });
    });
  });

  // Rate-limit middleware (before auth)
  router.use((req: Request, res: Response, next: NextFunction) => {
    const cfg = getConfig();
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (isBanned(ip)) {
      res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests' } });
      return;
    }
    if (!checkRateLimit(ip, 'http', cfg.rateLimit)) {
      res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests' } });
      return;
    }
    next();
  });

  // Auth middleware for all other routes
  router.use((req: Request, res: Response, next: NextFunction) => {
    try {
      authenticateRequest(req);
      next();
    } catch (err) {
      if (err instanceof AuthError) {
        const cfg = getConfig();
        const ip = req.ip || req.socket.remoteAddress || 'unknown';
        recordAuthFailure(ip, cfg.rateLimit);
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
