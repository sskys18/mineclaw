import type { LanguageModel } from 'ai';
import type { ProviderConfig } from '../config/types.js';
import { ProviderError } from '../shared/errors.js';

export function createModelFromConfig(config: ProviderConfig, modelId: string): LanguageModel {
  switch (config.type) {
    case 'anthropic':
      return createAnthropicModel(config, modelId);
    case 'openai':
      return createOpenAIModel(config, modelId);
    case 'google':
      return createGoogleModel(config, modelId);
    case 'ollama':
      return createOllamaModel(config, modelId);
    case 'openai-compatible':
      return createOpenAICompatibleModel(config, modelId);
    default:
      throw new ProviderError(`Unknown provider type: ${config.type}`);
  }
}

function createAnthropicModel(config: ProviderConfig, modelId: string): LanguageModel {
  // Dynamic import to avoid loading unused providers
  const { createAnthropic } = require('@ai-sdk/anthropic');
  const authToken = config.profile?.authToken || process.env.ANTHROPIC_AUTH_TOKEN;
  const apiKey = config.profile?.apiKey || process.env.ANTHROPIC_API_KEY;

  const provider = createAnthropic({
    // If using OAuth token, pass placeholder apiKey to avoid loadApiKey error
    apiKey: authToken ? 'oauth-placeholder' : apiKey,
    ...(config.baseURL && { baseURL: config.baseURL }),
    ...(config.profile?.headers && { headers: config.profile.headers }),
    // Custom fetch to swap x-api-key → Authorization: Bearer when using OAuth
    ...(authToken && {
      fetch: (url: string | URL | Request, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        headers.delete('x-api-key');
        headers.set('Authorization', `Bearer ${authToken}`);
        return globalThis.fetch(url, { ...init, headers });
      },
    }),
  });
  return provider(modelId);
}

function createOpenAIModel(config: ProviderConfig, modelId: string): LanguageModel {
  const { createOpenAI } = require('@ai-sdk/openai');
  const provider = createOpenAI({
    apiKey: config.profile?.apiKey || process.env.OPENAI_API_KEY,
    ...(config.baseURL && { baseURL: config.baseURL }),
    ...(config.profile?.headers && { headers: config.profile.headers }),
  });
  return provider(modelId);
}

function createGoogleModel(config: ProviderConfig, modelId: string): LanguageModel {
  const { createGoogleGenerativeAI } = require('@ai-sdk/google');
  const provider = createGoogleGenerativeAI({
    apiKey: config.profile?.apiKey || process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    ...(config.baseURL && { baseURL: config.baseURL }),
    ...(config.profile?.headers && { headers: config.profile.headers }),
  });
  return provider(modelId);
}

function createOllamaModel(config: ProviderConfig, modelId: string): LanguageModel {
  const { ollama } = require('ollama-ai-provider');
  return ollama(modelId, {
    baseURL: config.baseURL || process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
  });
}

function createOpenAICompatibleModel(config: ProviderConfig, modelId: string): LanguageModel {
  const { createOpenAICompatible } = require('@ai-sdk/openai-compatible');
  if (!config.baseURL) {
    throw new ProviderError(`baseURL required for openai-compatible provider ${config.id}`);
  }
  const provider = createOpenAICompatible({
    name: config.id,
    baseURL: config.baseURL,
    apiKey: config.profile?.apiKey || '',
    ...(config.profile?.headers && { headers: config.profile.headers }),
  });
  return provider.chatModel(modelId);
}

// Resolve a model string like "anthropic:claude-sonnet-4-20250514" or "gpt-4o"
export function resolveModel(modelSpec: string): LanguageModel {
  const colonIndex = modelSpec.indexOf(':');
  if (colonIndex > 0) {
    const providerId = modelSpec.slice(0, colonIndex);
    const modelId = modelSpec.slice(colonIndex + 1);
    const { getProvider } = require('./registry.js');
    const provider = getProvider(providerId);
    if (!provider) throw new ProviderError(`Provider not found: ${providerId}`);
    return provider.createModel(modelId);
  }

  // Infer provider from model name
  const { getProvider } = require('./registry.js');
  if (modelSpec.startsWith('claude-') || modelSpec.startsWith('claude3')) {
    const provider = getProvider('anthropic');
    if (provider) return provider.createModel(modelSpec);
  }
  if (modelSpec.startsWith('gpt-') || modelSpec.startsWith('o1') || modelSpec.startsWith('o3') || modelSpec.startsWith('o4')) {
    const provider = getProvider('openai');
    if (provider) return provider.createModel(modelSpec);
  }
  if (modelSpec.startsWith('gemini-') || modelSpec.startsWith('gemma-')) {
    const provider = getProvider('google');
    if (provider) return provider.createModel(modelSpec);
  }
  if (modelSpec.startsWith('deepseek-')) {
    const provider = getProvider('deepseek');
    if (provider) return provider.createModel(modelSpec);
  }

  // Default to first available provider
  throw new ProviderError(`Cannot resolve model: ${modelSpec}. Specify provider:model format.`);
}
