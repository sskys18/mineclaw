import type { MineclawConfig } from './schema.js';

export function getDefaultConfig(): MineclawConfig {
  return {
    gateway: {
      host: '0.0.0.0',
      port: 3100,
      maxPayload: 10 * 1024 * 1024,
      tickIntervalMs: 30000,
      healthcheckIntervalMs: 300000,
    },
    agents: {
      default: 'main',
      list: [
        {
          id: 'main',
          displayName: 'Mineclaw',
          model: 'claude-sonnet-4-20250514',
          systemPrompt: 'You are Mineclaw, a helpful personal AI assistant.',
          maxSteps: 10,
        },
      ],
    },
    providers: [],
    routing: { bindings: [] },
    session: {
      dmScope: 'per-peer',
      maxHistory: 200,
    },
    telegram: { enabled: false },
    memory: {
      enabled: true,
      embeddingProvider: 'openai',
      embeddingModel: 'text-embedding-3-small',
      ollamaModel: 'nomic-embed-text',
      chunkOverlap: 0.12,
      decayHalfLifeDays: 30,
      compressionAfterDays: 14,
    },
    cron: { jobs: [] },
    browser: {
      maxInstances: 2,
      memoryLimitMb: 512,
      timeout: 30000,
    },
    rateLimit: {
      httpPerMinute: 60,
      wsPerMinute: 30,
      authFailMax: 5,
      authFailBanMinutes: 15,
    },
  };
}
