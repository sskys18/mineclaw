import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import JSON5 from 'json5';
import { MineclawConfigSchema, type MineclawConfig } from './schema.js';
import { getConfigPath } from './paths.js';
import { getDefaultConfig } from './defaults.js';
import { ConfigError } from '../shared/errors.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('config');

let currentConfig: MineclawConfig | null = null;

export function loadConfig(path?: string): MineclawConfig {
  const configPath = path || getConfigPath();

  if (!existsSync(configPath)) {
    log.info({ path: configPath }, 'No config file found, using defaults');
    currentConfig = getDefaultConfig();
    return currentConfig;
  }

  try {
    const raw = readFileSync(configPath, 'utf-8');
    const parsed = JSON5.parse(raw);

    // Merge env vars into config
    const merged = applyEnvOverrides(parsed);

    const result = MineclawConfigSchema.safeParse(merged);
    if (!result.success) {
      const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ');
      throw new ConfigError(`Invalid config: ${issues}`, result.error.issues);
    }

    currentConfig = result.data;
    log.info({ path: configPath }, 'Config loaded');
    return currentConfig;
  } catch (err) {
    if (err instanceof ConfigError) throw err;
    throw new ConfigError(`Failed to load config from ${configPath}: ${err}`);
  }
}

export function getConfig(): MineclawConfig {
  if (!currentConfig) return loadConfig();
  return currentConfig;
}

export function setConfig(config: MineclawConfig): void {
  currentConfig = config;
}

export function reloadConfig(): MineclawConfig {
  currentConfig = null;
  return loadConfig();
}

export function writeDefaultConfig(path?: string): void {
  const configPath = path || getConfigPath();
  if (existsSync(configPath)) {
    throw new ConfigError(`Config already exists at ${configPath}`);
  }
  const content = JSON5.stringify(getDefaultConfig(), null, 2);
  writeFileSync(configPath, content, 'utf-8');
  log.info({ path: configPath }, 'Default config written');
}

export function writeConfigFromSetup(overrides: Record<string, unknown>): void {
  const configPath = getConfigPath();
  const defaults = JSON.parse(JSON.stringify(getDefaultConfig()));
  const merged = deepMerge(defaults, overrides);

  const result = MineclawConfigSchema.safeParse(merged);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ');
    throw new ConfigError(`Invalid config from setup: ${issues}`, result.error.issues);
  }

  const content = JSON5.stringify(result.data, null, 2);
  writeFileSync(configPath, content, 'utf-8');
  currentConfig = result.data;
  log.info({ path: configPath }, 'Config written from setup');
}

export function saveConfig(patch: Record<string, unknown>): void {
  const configPath = getConfigPath();
  const current = getConfig();
  const cloned = JSON.parse(JSON.stringify(current));
  const merged = deepMerge(cloned, patch);

  const result = MineclawConfigSchema.safeParse(merged);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ');
    throw new ConfigError(`Invalid config after patch: ${issues}`, result.error.issues);
  }

  const content = JSON5.stringify(result.data, null, 2);
  writeFileSync(configPath, content, 'utf-8');
  currentConfig = result.data;
  log.info('Config saved to disk');
}

function deepMerge(target: Record<string, unknown>, source: Record<string, unknown>): Record<string, unknown> {
  for (const key of Object.keys(source)) {
    const srcVal = source[key];
    const tgtVal = target[key];
    if (
      srcVal && typeof srcVal === 'object' && !Array.isArray(srcVal) &&
      tgtVal && typeof tgtVal === 'object' && !Array.isArray(tgtVal)
    ) {
      target[key] = deepMerge(tgtVal as Record<string, unknown>, srcVal as Record<string, unknown>);
    } else {
      target[key] = srcVal;
    }
  }
  return target;
}

function applyEnvOverrides(config: Record<string, unknown>): Record<string, unknown> {
  const result = { ...config };

  // Gateway overrides (env fills in missing values only)
  if (process.env.MINECLAW_HOST || process.env.MINECLAW_PORT || process.env.MINECLAW_TOKEN) {
    const gw = (result.gateway as Record<string, unknown>) || {};
    if (process.env.MINECLAW_HOST && !gw.host) gw.host = process.env.MINECLAW_HOST;
    if (process.env.MINECLAW_PORT && !gw.port) gw.port = parseInt(process.env.MINECLAW_PORT, 10);
    if (process.env.MINECLAW_TOKEN && !gw.token) gw.token = process.env.MINECLAW_TOKEN;
    if (process.env.HEALTHCHECK_PING_URL && !gw.healthcheckPingUrl) gw.healthcheckPingUrl = process.env.HEALTHCHECK_PING_URL;
    result.gateway = gw;
  }

  // Telegram override (env fills in missing token, does not replace config)
  if (process.env.TELEGRAM_BOT_TOKEN) {
    const tg = (result.telegram as Record<string, unknown>) || {};
    if (!tg.token) {
      tg.token = process.env.TELEGRAM_BOT_TOKEN;
    }
    if (!('enabled' in tg)) tg.enabled = true;
    result.telegram = tg;
  }

  return result;
}
