import pino from 'pino';
import { resolve } from 'node:path';
import { mkdirSync, appendFileSync } from 'node:fs';
import { getDataDir, appLogPath } from './paths.js';

let rootLogger: pino.Logger | null = null;
let logFilePath: string | null = null;

export function getLogFilePath(): string {
  if (!logFilePath) logFilePath = appLogPath();
  return logFilePath;
}

export function initLogger(level = 'info'): pino.Logger {
  if (rootLogger) return rootLogger;

  logFilePath = appLogPath();

  rootLogger = pino({
    level,
    transport: {
      targets: [
        {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'HH:MM:ss',
            ignore: 'pid,hostname',
          },
          level,
        },
        {
          target: 'pino/file',
          options: { destination: logFilePath, mkdir: true },
          level,
        },
      ],
    },
  });

  return rootLogger;
}

export function getLogger(): pino.Logger {
  if (!rootLogger) return initLogger();
  return rootLogger;
}

export function createSubLogger(name: string): pino.Logger {
  return getLogger().child({ subsystem: name });
}

export function auditLog(entry: {
  event: string;
  actor?: string;
  details?: Record<string, unknown>;
}): void {
  try {
    const logsDir = resolve(getDataDir(), 'logs');
    mkdirSync(logsDir, { recursive: true });
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      ...entry,
    });
    appendFileSync(resolve(logsDir, 'audit.jsonl'), line + '\n');
  } catch {
    // Audit logging is best-effort
  }
}
