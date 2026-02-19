import type { ProviderEntry } from './types.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('fetch-models');

export interface ModelInfo {
  id: string;
  name?: string;
  created?: number;
}

export interface ProviderModels {
  providerId: string;
  models: ModelInfo[];
  error?: string;
  fetchedAt: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const FETCH_TIMEOUT_MS = 5_000;

const cache = new Map<string, ProviderModels>();

export function invalidateModelCache(providerId?: string): void {
  if (providerId) {
    cache.delete(providerId);
  } else {
    cache.clear();
  }
}

export async function fetchModelsForProvider(entry: ProviderEntry): Promise<ProviderModels> {
  const id = entry.config.id;
  const cached = cache.get(id);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached;
  }

  try {
    const models = await fetchFromAPI(entry);
    const result: ProviderModels = { providerId: id, models, fetchedAt: Date.now() };
    cache.set(id, result);
    return result;
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    log.warn({ providerId: id, err: errorMsg }, 'Failed to fetch models');

    // Fall back to static config models if available
    const fallbackModels = (entry.config.models || []).map((m) => ({ id: m }));
    const result: ProviderModels = {
      providerId: id,
      models: fallbackModels,
      error: errorMsg,
      fetchedAt: Date.now(),
    };
    // Cache errors too to prevent hammering a down provider
    cache.set(id, result);
    return result;
  }
}

async function fetchFromAPI(entry: ProviderEntry): Promise<ModelInfo[]> {
  const { config } = entry;
  switch (config.type) {
    case 'anthropic':
      return fetchAnthropic(config);
    case 'openai':
      return fetchOpenAI(config);
    case 'google':
      return fetchGoogle(config);
    case 'ollama':
      return fetchOllama(config);
    case 'openai-compatible':
      return fetchOpenAICompatible(config);
    default:
      return [];
  }
}

interface ProviderConfig {
  type: string;
  id: string;
  baseURL?: string;
  profile?: {
    apiKey?: string;
    authToken?: string;
    headers?: Record<string, string>;
  };
  models?: string[];
}

async function fetchAnthropic(config: ProviderConfig): Promise<ModelInfo[]> {
  const baseURL = config.baseURL || 'https://api.anthropic.com';
  const authToken = config.profile?.authToken || process.env.ANTHROPIC_AUTH_TOKEN;
  const apiKey = config.profile?.apiKey;

  const headers: Record<string, string> = {
    'anthropic-version': '2023-06-01',
  };
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  } else if (apiKey) {
    headers['x-api-key'] = apiKey;
  }

  const res = await fetch(`${baseURL}/v1/models`, {
    headers,
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${res.statusText}`);

  const body = await res.json() as { data?: Array<{ id: string; display_name?: string; created_at?: string }> };
  return (body.data || []).map((m) => ({
    id: m.id,
    name: m.display_name,
    ...(m.created_at ? { created: Math.floor(new Date(m.created_at).getTime() / 1000) } : {}),
  }));
}

async function fetchOpenAI(config: ProviderConfig): Promise<ModelInfo[]> {
  const baseURL = config.baseURL || 'https://api.openai.com';
  const apiKey = config.profile?.apiKey || process.env.OPENAI_API_KEY;

  const res = await fetch(`${baseURL}/v1/models`, {
    headers: { 'Authorization': `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`OpenAI API ${res.status}: ${res.statusText}`);

  const body = await res.json() as { data?: Array<{ id: string; created?: number; owned_by?: string }> };
  return (body.data || []).map((m) => ({
    id: m.id,
    created: m.created,
  }));
}

async function fetchGoogle(config: ProviderConfig): Promise<ModelInfo[]> {
  const baseURL = config.baseURL || 'https://generativelanguage.googleapis.com';
  const apiKey = config.profile?.apiKey || process.env.GOOGLE_GENERATIVE_AI_API_KEY;

  const res = await fetch(`${baseURL}/v1beta/models?key=${apiKey}`, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Google API ${res.status}: ${res.statusText}`);

  const body = await res.json() as { models?: Array<{ name: string; displayName?: string }> };
  return (body.models || []).map((m) => ({
    // Google returns "models/gemini-pro" — strip "models/" prefix
    id: m.name.replace(/^models\//, ''),
    name: m.displayName,
  }));
}

async function fetchOllama(config: ProviderConfig): Promise<ModelInfo[]> {
  const baseURL = config.baseURL || process.env.OLLAMA_BASE_URL || 'http://localhost:11434';

  const res = await fetch(`${baseURL}/api/tags`, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Ollama API ${res.status}: ${res.statusText}`);

  const body = await res.json() as { models?: Array<{ name: string; modified_at?: string }> };
  return (body.models || []).map((m) => ({
    id: m.name,
    ...(m.modified_at ? { created: Math.floor(new Date(m.modified_at).getTime() / 1000) } : {}),
  }));
}

async function fetchOpenAICompatible(config: ProviderConfig): Promise<ModelInfo[]> {
  if (!config.baseURL) return [];
  const apiKey = config.profile?.apiKey;

  const headers: Record<string, string> = {};
  if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

  const res = await fetch(`${config.baseURL}/models`, {
    headers,
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`${config.id} API ${res.status}: ${res.statusText}`);

  const body = await res.json() as { data?: Array<{ id: string; created?: number }> };
  return (body.data || []).map((m) => ({
    id: m.id,
    created: m.created,
  }));
}
