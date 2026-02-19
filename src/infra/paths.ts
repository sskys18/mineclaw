import { resolve } from 'node:path';
import { existsSync, mkdirSync } from 'node:fs';

let dataDir: string | null = null;

export function getDataDir(): string {
  if (dataDir) return dataDir;
  dataDir = resolve(process.env.MINECLAW_DATA_DIR || resolve(process.env.HOME || '~', '.mineclaw'));
  return dataDir;
}

export function setDataDir(dir: string): void {
  dataDir = resolve(dir);
}

export function ensureDataDirs(): void {
  const base = getDataDir();
  const dirs = [
    base,
    resolve(base, 'state'),
    resolve(base, 'state', 'identity'),
    resolve(base, 'state', 'auth'),
    resolve(base, 'memory'),
    resolve(base, 'media'),
    resolve(base, 'backups'),
    resolve(base, 'logs'),
    resolve(base, 'skills'),
    resolve(base, 'hooks'),
  ];
  for (const dir of dirs) {
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
  }
}

export function resolveDataPath(...segments: string[]): string {
  return resolve(getDataDir(), ...segments);
}

export function configFilePath(): string {
  return resolveDataPath('config.json5');
}

export function sessionsFilePath(): string {
  return resolveDataPath('state', 'sessions.jsonl');
}

export function memoryDbPath(): string {
  return resolveDataPath('memory', 'memory.db');
}

export function deviceIdentityPath(): string {
  return resolveDataPath('state', 'identity', 'device.json');
}

export function pairedDevicesPath(): string {
  return resolveDataPath('paired-devices.json');
}

export function openaiCredentialsPath(): string {
  return resolveDataPath('state', 'auth', 'openai.json');
}

export function auditLogPath(): string {
  return resolveDataPath('logs', 'audit.jsonl');
}

export function appLogPath(): string {
  return resolveDataPath('logs', 'mineclaw.log');
}
