import { createSubLogger, auditLog } from '../infra/logger.js';

const log = createSubLogger('rate-limit');

interface SlidingWindow {
  timestamps: number[];
  authFailures: number;
  bannedUntil: number | null;
}

const windows = new Map<string, SlidingWindow>();

export interface RateLimitConfig {
  httpPerMinute: number;
  wsPerMinute: number;
  authFailMax: number;
  authFailBanMinutes: number;
}

function getWindow(ip: string): SlidingWindow {
  let window = windows.get(ip);
  if (!window) {
    window = { timestamps: [], authFailures: 0, bannedUntil: null };
    windows.set(ip, window);
  }
  return window;
}

export function checkRateLimit(ip: string, type: 'http' | 'ws', config: RateLimitConfig): boolean {
  const window = getWindow(ip);
  const now = Date.now();

  // Check ban
  if (window.bannedUntil && now < window.bannedUntil) {
    return false;
  }
  if (window.bannedUntil && now >= window.bannedUntil) {
    // Ban expired
    window.bannedUntil = null;
    window.authFailures = 0;
  }

  // Sliding window: remove timestamps older than 1 minute
  const oneMinuteAgo = now - 60000;
  window.timestamps = window.timestamps.filter((ts) => ts > oneMinuteAgo);

  // Check limit
  const limit = type === 'http' ? config.httpPerMinute : config.wsPerMinute;
  if (window.timestamps.length >= limit) {
    log.warn({ ip, type, count: window.timestamps.length }, 'Rate limit exceeded');
    return false;
  }

  window.timestamps.push(now);
  return true;
}

export function recordAuthFailure(ip: string, config: RateLimitConfig): void {
  const window = getWindow(ip);
  window.authFailures++;

  if (window.authFailures >= config.authFailMax) {
    window.bannedUntil = Date.now() + config.authFailBanMinutes * 60 * 1000;
    log.warn({ ip, failures: window.authFailures, banMinutes: config.authFailBanMinutes }, 'IP banned for auth failures');
    auditLog({
      event: 'ip_banned',
      details: { ip, failures: window.authFailures, banMinutes: config.authFailBanMinutes },
    });
  }
}

export function resetAuthFailures(ip: string): void {
  const window = windows.get(ip);
  if (window) {
    window.authFailures = 0;
  }
}

export function isBanned(ip: string): boolean {
  const window = windows.get(ip);
  if (!window?.bannedUntil) return false;
  if (Date.now() >= window.bannedUntil) {
    window.bannedUntil = null;
    window.authFailures = 0;
    return false;
  }
  return true;
}

// Cleanup stale entries periodically
setInterval(() => {
  const cutoff = Date.now() - 5 * 60 * 1000; // 5 minutes
  for (const [ip, window] of windows) {
    if (window.timestamps.length === 0 && !window.bannedUntil && window.authFailures === 0) {
      windows.delete(ip);
    }
  }
}, 60000);
