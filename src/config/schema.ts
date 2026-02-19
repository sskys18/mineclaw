import { z } from 'zod';

// Provider config
const ProviderProfileSchema = z.object({
  apiKey: z.string().optional(),
  authToken: z.string().optional(),
  baseURL: z.string().url().optional(),
  headers: z.record(z.string()).optional(),
});

const ProviderSchema = z.object({
  id: z.string(),
  type: z.enum([
    'anthropic', 'openai', 'google', 'ollama',
    'openai-compatible',
  ]),
  profile: ProviderProfileSchema.optional(),
  baseURL: z.string().optional(),
  models: z.array(z.string()).optional(),
});

// Tool policy
const ToolPolicySchema = z.object({
  allow: z.array(z.string()).optional(),
  deny: z.array(z.string()).optional(),
});

// Agent config
const AgentSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/i),
  displayName: z.string().optional(),
  model: z.string(),
  provider: z.string().optional(),
  systemPrompt: z.string().optional(),
  systemPromptFile: z.string().optional(),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().positive().optional(),
  maxSteps: z.number().positive().optional(),
  tools: ToolPolicySchema.optional(),
  skills: z.array(z.string()).optional(),
  fallbackModels: z.array(z.string()).optional(),
});

// Route binding
const BindingMatchSchema = z.object({
  channel: z.string(),
  accountId: z.string().optional(),
  peer: z.object({
    kind: z.enum(['direct', 'group', 'channel']),
    id: z.string(),
  }).optional(),
});

const BindingSchema = z.object({
  agentId: z.string(),
  match: BindingMatchSchema,
});

// Session config
const SessionSchema = z.object({
  dmScope: z.enum(['main', 'per-peer', 'per-channel-peer', 'per-account-channel-peer']).default('per-peer'),
  identityLinks: z.record(z.array(z.string())).optional(),
  maxHistory: z.number().positive().default(200),
});

// Telegram channel config
const TelegramSchema = z.object({
  enabled: z.boolean().default(false),
  token: z.string().optional(),
  allowedUsers: z.array(z.union([z.string(), z.number()])).optional(),
  adminUsers: z.array(z.union([z.string(), z.number()])).optional(),
  webhook: z.object({
    enabled: z.boolean().default(false),
    url: z.string().url().optional(),
    secretToken: z.string().optional(),
  }).optional(),
});

// Memory config
const MemorySchema = z.object({
  enabled: z.boolean().default(true),
  embeddingProvider: z.enum(['openai', 'ollama']).default('openai'),
  embeddingModel: z.string().default('text-embedding-3-small'),
  ollamaModel: z.string().default('nomic-embed-text'),
  chunkOverlap: z.number().min(0).max(1).default(0.12),
  decayHalfLifeDays: z.number().positive().default(30),
  compressionAfterDays: z.number().positive().default(14),
  reranker: z.object({
    enabled: z.boolean().default(true),
    model: z.string().default('gemini-2.0-flash'),
  }).optional(),
});

// Cron job config
const CronJobSchema = z.object({
  id: z.string(),
  schedule: z.string(),
  agentId: z.string().optional(),
  prompt: z.string(),
  channel: z.string().optional(),
  peer: z.string().optional(),
  enabled: z.boolean().default(true),
});

// Browser config
const BrowserSchema = z.object({
  maxInstances: z.number().positive().default(2),
  memoryLimitMb: z.number().positive().default(512),
  timeout: z.number().positive().default(30000),
});

// Gateway config
const GatewaySchema = z.object({
  host: z.string().default('0.0.0.0'),
  port: z.number().int().min(1).max(65535).default(3100),
  token: z.string().optional(),
  maxPayload: z.number().positive().default(10 * 1024 * 1024),
  tickIntervalMs: z.number().positive().default(30000),
  healthcheckPingUrl: z.string().url().optional(),
  healthcheckIntervalMs: z.number().positive().default(300000),
  tls: z.object({
    enabled: z.boolean().default(false),
    certPath: z.string().optional(),
    keyPath: z.string().optional(),
  }).optional(),
});

// Rate limiter config
const RateLimitSchema = z.object({
  httpPerMinute: z.number().positive().default(60),
  wsPerMinute: z.number().positive().default(30),
  authFailMax: z.number().positive().default(5),
  authFailBanMinutes: z.number().positive().default(15),
});

// Full config schema
export const MineclawConfigSchema = z.object({
  gateway: GatewaySchema.default({}),
  agents: z.object({
    default: z.string().default('main'),
    list: z.array(AgentSchema).default([]),
  }).default({}),
  providers: z.array(ProviderSchema).default([]),
  routing: z.object({
    bindings: z.array(BindingSchema).default([]),
  }).default({}),
  session: SessionSchema.default({}),
  telegram: TelegramSchema.default({}),
  memory: MemorySchema.default({}),
  cron: z.object({
    jobs: z.array(CronJobSchema).default([]),
  }).default({}),
  browser: BrowserSchema.default({}),
  rateLimit: RateLimitSchema.default({}),
});

export type MineclawConfig = z.infer<typeof MineclawConfigSchema>;
export type AgentConfig = z.infer<typeof AgentSchema>;
export type ProviderConfig = z.infer<typeof ProviderSchema>;
export type BindingConfig = z.infer<typeof BindingSchema>;
export type CronJobConfig = z.infer<typeof CronJobSchema>;
