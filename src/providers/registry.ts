import type { ProviderConfig } from '../config/types.js';
import type { ProviderEntry } from './types.js';
import { createModelFromConfig } from './create-model.js';
import { invalidateModelCache } from './fetch-models.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('providers');

const providers = new Map<string, ProviderEntry>();

export function registerProvider(config: ProviderConfig): void {
  const entry: ProviderEntry = {
    config,
    createModel: (modelId: string) => createModelFromConfig(config, modelId),
  };
  providers.set(config.id, entry);
  log.debug({ id: config.id, type: config.type }, 'Provider registered');
}

export function getProvider(id: string): ProviderEntry | undefined {
  return providers.get(id);
}

export function listProviders(): ProviderEntry[] {
  return [...providers.values()];
}

export function clearProviders(): void {
  providers.clear();
}

export function initProvidersFromConfig(configs: ProviderConfig[]): void {
  invalidateModelCache();
  clearProviders();
  for (const config of configs) {
    registerProvider(config);
  }
  // Register built-in providers from env vars
  registerBuiltInProviders();
}

function registerBuiltInProviders(): void {
  // Load stored OpenAI credentials if no env var set
  if (!process.env.OPENAI_API_KEY) {
    try {
      const { loadCredentials } = require('../auth/openai-oauth.js');
      const creds = loadCredentials();
      if (creds?.apiKey) process.env.OPENAI_API_KEY = creds.apiKey;
    } catch {
      // openai-oauth module may not be available during init
    }
  }

  // Auto-register providers based on available API keys
  if (process.env.ANTHROPIC_API_KEY && !providers.has('anthropic')) {
    registerProvider({ id: 'anthropic', type: 'anthropic' });
  }
  if (process.env.OPENAI_API_KEY && !providers.has('openai')) {
    registerProvider({ id: 'openai', type: 'openai' });
  }
  if (process.env.GOOGLE_GENERATIVE_AI_API_KEY && !providers.has('google')) {
    registerProvider({ id: 'google', type: 'google' });
  }
  // Ollama is always available (local)
  if (!providers.has('ollama')) {
    registerProvider({
      id: 'ollama',
      type: 'ollama',
      baseURL: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
    });
  }
  // OpenAI-compatible providers from env
  const compatProviders: Array<{ id: string; env: string; baseURL: string }> = [
    { id: 'deepseek', env: 'DEEPSEEK_API_KEY', baseURL: 'https://api.deepseek.com/v1' },
    { id: 'groq', env: 'GROQ_API_KEY', baseURL: 'https://api.groq.com/openai/v1' },
    { id: 'openrouter', env: 'OPENROUTER_API_KEY', baseURL: 'https://openrouter.ai/api/v1' },
    { id: 'together', env: 'TOGETHER_API_KEY', baseURL: 'https://api.together.xyz/v1' },
    { id: 'fireworks', env: 'FIREWORKS_API_KEY', baseURL: 'https://api.fireworks.ai/inference/v1' },
    { id: 'moonshot', env: 'MOONSHOT_API_KEY', baseURL: 'https://api.moonshot.cn/v1' },
  ];
  for (const { id, env, baseURL } of compatProviders) {
    if (process.env[env] && !providers.has(id)) {
      registerProvider({
        id,
        type: 'openai-compatible',
        baseURL,
        profile: { apiKey: process.env[env] },
      });
    }
  }
}
