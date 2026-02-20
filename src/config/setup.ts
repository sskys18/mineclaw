import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { existsSync } from 'node:fs';
import { loadCredentials, login } from '../auth/openai-oauth.js';
import { fetchModelsForProvider, type ModelInfo } from '../providers/fetch-models.js';
import type { ProviderEntry } from '../providers/types.js';
import { writeConfigFromSetup } from './loader.js';
import { getConfigPath } from './paths.js';

// ── Provider definitions ──

interface ProviderDef {
  label: string;
  envVar?: string;
  type: 'anthropic' | 'openai' | 'google' | 'ollama' | 'openai-compatible';
  id: string;
  defaultModel: string;
  baseURL?: string;
  isOAuth?: boolean;
}

const PROVIDERS: ProviderDef[] = [
  { label: 'Anthropic', envVar: 'ANTHROPIC_API_KEY', type: 'anthropic', id: 'anthropic', defaultModel: 'claude-sonnet-4-20250514' },
  { label: 'OpenAI', envVar: 'OPENAI_API_KEY', type: 'openai', id: 'openai', defaultModel: 'gpt-4o' },
  { label: 'Google', envVar: 'GOOGLE_GENERATIVE_AI_API_KEY', type: 'google', id: 'google', defaultModel: 'gemini-2.0-flash' },
  { label: 'ChatGPT Login', type: 'openai', id: 'openai', defaultModel: 'gpt-4o', isOAuth: true },
  { label: 'DeepSeek', envVar: 'DEEPSEEK_API_KEY', type: 'openai-compatible', id: 'deepseek', defaultModel: 'deepseek-chat', baseURL: 'https://api.deepseek.com/v1' },
  { label: 'Groq', envVar: 'GROQ_API_KEY', type: 'openai-compatible', id: 'groq', defaultModel: 'llama-3.3-70b-versatile', baseURL: 'https://api.groq.com/openai/v1' },
  { label: 'OpenRouter', envVar: 'OPENROUTER_API_KEY', type: 'openai-compatible', id: 'openrouter', defaultModel: 'anthropic/claude-sonnet-4-20250514', baseURL: 'https://openrouter.ai/api/v1' },
  { label: 'Ollama (local)', type: 'ollama', id: 'ollama', defaultModel: 'llama3.2' },
];

const FALLBACK_MODELS: Record<string, string[]> = {
  anthropic: ['claude-sonnet-4-20250514', 'claude-haiku-4-20250414', 'claude-opus-4-20250514'],
  openai: ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1', 'gpt-4.1-mini', 'o4-mini', 'o3', 'codex-mini-latest'],
  google: ['gemini-2.0-flash', 'gemini-2.5-pro', 'gemini-2.5-flash'],
  deepseek: ['deepseek-chat', 'deepseek-reasoner'],
  groq: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'mixtral-8x7b-32768'],
  openrouter: ['anthropic/claude-sonnet-4-20250514', 'openai/gpt-4o', 'google/gemini-2.0-flash-001'],
  ollama: ['llama3.2', 'llama3.1', 'mistral', 'codellama'],
};

// ── Detection ──

function detectProviders(): Map<number, boolean> {
  const detected = new Map<number, boolean>();
  const openaiCreds = loadCredentials();

  for (let i = 0; i < PROVIDERS.length; i++) {
    const p = PROVIDERS[i];
    if (p.isOAuth) {
      // ChatGPT Login is always shown, never marked detected
      detected.set(i, false);
      continue;
    }
    if (p.envVar && process.env[p.envVar]) {
      detected.set(i, true);
      continue;
    }
    // OpenAI also detected if stored OAuth creds exist
    if (p.id === 'openai' && openaiCreds) {
      detected.set(i, true);
      continue;
    }
    detected.set(i, false);
  }
  return detected;
}

function getApiKeyForProvider(def: ProviderDef): string | undefined {
  if (def.envVar && process.env[def.envVar]) return process.env[def.envVar];
  if (def.id === 'openai') {
    const creds = loadCredentials();
    if (creds) return creds.apiKey;
  }
  return undefined;
}

// ── Model fetching ──

async function fetchModelsForSetup(def: ProviderDef): Promise<ModelInfo[]> {
  const apiKey = getApiKeyForProvider(def);

  // Codex OAuth tokens can't list models — use curated fallback
  if (def.id === 'openai' && apiKey && !(def.envVar && process.env[def.envVar!])) {
    const fallback = FALLBACK_MODELS[def.id] || [def.defaultModel];
    return fallback.map((id) => ({ id }));
  }

  // Build a lightweight ProviderEntry for the fetch-models API
  const entry: ProviderEntry = {
    config: {
      id: def.id,
      type: def.type,
      ...(def.baseURL ? { baseURL: def.baseURL } : {}),
      ...(apiKey ? { profile: { apiKey } } : {}),
    },
    createModel: () => { throw new Error('not used'); },
  };

  try {
    const result = await fetchModelsForProvider(entry);
    if (result.models.length > 0) return result.models;
  } catch {
    // Fall through to fallback
  }

  // Return curated fallback
  const fallback = FALLBACK_MODELS[def.id] || [def.defaultModel];
  return fallback.map((id) => ({ id }));
}

// ── TUI helpers ──

async function promptChoice(rl: ReturnType<typeof createInterface>, prompt: string, max: number, defaultVal: number): Promise<number> {
  while (true) {
    const answer = await rl.question(`  ${prompt} [${defaultVal}]: `);
    if (answer.trim() === '') return defaultVal;
    const n = parseInt(answer.trim(), 10);
    if (!isNaN(n) && n >= 0 && n <= max) return n;
    console.log(`  Please enter a number between 0 and ${max}.`);
  }
}

async function promptString(rl: ReturnType<typeof createInterface>, prompt: string, defaultVal: string): Promise<string> {
  const answer = await rl.question(`  ${prompt} [${defaultVal}]: `);
  return answer.trim() || defaultVal;
}

// ── Main flow ──

export interface InitOptions {
  skipAuth?: boolean;
}

export async function runInit(opts: InitOptions = {}): Promise<void> {
  const configPath = getConfigPath();
  if (existsSync(configPath)) {
    console.log(`Config already exists at ${configPath}`);
    console.log('Delete it first if you want to re-initialize.');
    return;
  }

  const isTTY = process.stdin.isTTY && process.stdout.isTTY;

  if (!isTTY) {
    return runNonInteractive();
  }

  const rl = createInterface({ input: stdin, output: stdout });

  try {
    console.log();
    console.log('  Mineclaw — Setup');
    console.log();

    // ── Provider selection (retry loop) ──
    const detected = detectProviders();

    // Default to first detected provider, or 1 (Anthropic)
    let defaultProvider = 1;
    for (let i = 0; i < PROVIDERS.length; i++) {
      if (detected.get(i) && !PROVIDERS[i].isOAuth) {
        defaultProvider = i + 1;
        break;
      }
    }

    let chosenDef: ProviderDef;

    while (true) {
      console.log('  Connect a provider:');
      console.log();
      for (let i = 0; i < PROVIDERS.length; i++) {
        const p = PROVIDERS[i];
        const tag = detected.get(i) && !p.isOAuth ? ' (detected \u2713)' : '';
        const arrow = p.isOAuth ? ' \u2192 OAuth browser flow' : '';
        console.log(`    [${i + 1}] ${p.label}${tag}${arrow}`);
      }
      console.log();

      const providerChoice = await promptChoice(rl, 'Choice', PROVIDERS.length, defaultProvider);
      chosenDef = PROVIDERS[providerChoice - 1];

      // Handle ChatGPT Login (OAuth flow)
      if (chosenDef.isOAuth) {
        if (opts.skipAuth) {
          console.log('  OAuth skipped (--no-auth). Choose another provider.');
          console.log();
          continue;
        }
        console.log();
        try {
          await login();
          console.log();
          // After login, use OpenAI provider
          chosenDef = PROVIDERS[1]; // OpenAI entry
          break;
        } catch (err) {
          console.log(`  Login failed: ${err instanceof Error ? err.message : err}`);
          console.log('  Choose another provider.');
          console.log();
          continue;
        }
      }

      // If provider has no credentials, prompt for API key
      const hasKey = !!getApiKeyForProvider(chosenDef);
      if (!hasKey) {
        console.log();
        const envName = chosenDef.envVar || `${chosenDef.id.toUpperCase()}_API_KEY`;
        const key = await rl.question(`  Enter ${envName}: `);
        if (key.trim()) {
          process.env[envName] = key.trim();
        } else {
          console.log('  No key provided. Choose another provider.');
          console.log();
          continue;
        }
      }

      break; // valid provider + creds
    }

    // ── Model selection ──
    console.log();
    console.log(`  Fetching models from ${chosenDef.label}...`);
    const models = await fetchModelsForSetup(chosenDef);

    // Show at most 20 models
    const displayModels = models.slice(0, 20);
    console.log();
    console.log('  Select a model:');
    console.log();
    for (let i = 0; i < displayModels.length; i++) {
      console.log(`    [${i + 1}] ${displayModels[i].id}`);
    }
    console.log(`    [0] Custom (type model ID)`);
    console.log();

    // Default to the provider's default model if in list, else 1
    let defaultModelIdx = 1;
    const defaultModelPos = displayModels.findIndex((m) => m.id === chosenDef.defaultModel);
    if (defaultModelPos >= 0) defaultModelIdx = defaultModelPos + 1;

    const modelChoice = await promptChoice(rl, 'Choice', displayModels.length, defaultModelIdx);

    let chosenModel: string;
    if (modelChoice === 0) {
      chosenModel = await rl.question('  Model ID: ');
      chosenModel = chosenModel.trim() || chosenDef.defaultModel;
    } else {
      chosenModel = displayModels[modelChoice - 1].id;
    }

    // ── Gateway settings ──
    console.log();
    const port = await promptString(rl, 'Gateway port', '3100');
    const token = await rl.question('  Auth token (blank = open): ');

    // ── Telegram (optional) ──
    console.log();
    console.log('  ── Telegram (optional) ──');
    console.log();

    let telegramEnabled = false;
    let telegramToken = '';
    let telegramAllowedUsers: number[] = [];

    const envTelegramToken = process.env.TELEGRAM_BOT_TOKEN;
    const defaultTelegram = envTelegramToken ? 'Y' : 'N';
    if (envTelegramToken) {
      console.log(`  TELEGRAM_BOT_TOKEN detected in environment.`);
    }

    const connectTelegram = await rl.question(`  Connect Telegram bot? (y/N) [${defaultTelegram}]: `);
    const wantsTelegram = connectTelegram.trim().toLowerCase() === 'y' || (connectTelegram.trim() === '' && defaultTelegram === 'Y');

    if (wantsTelegram) {
      // Prompt for bot token (pre-fill from env if available)
      if (envTelegramToken) {
        const masked = envTelegramToken.slice(0, 6) + '...' + envTelegramToken.slice(-4);
        const useEnv = await rl.question(`  Use detected token (${masked})? (Y/n): `);
        const answer = useEnv.trim().toLowerCase();
        if (answer === '' || answer === 'y' || answer === 'yes') {
          telegramToken = envTelegramToken;
        } else if (answer !== 'n' && answer !== 'no' && useEnv.trim().includes(':')) {
          // User pasted a bot token directly — use it
          telegramToken = useEnv.trim();
        }
        // Otherwise (typed 'n' or something else): fall through to manual prompt
      }

      if (!telegramToken) {
        while (!telegramToken) {
          const entered = await rl.question('  Bot token (from @BotFather): ');
          if (entered.trim()) {
            telegramToken = entered.trim();
          } else {
            console.log('  Bot token is required.');
          }
        }
      }

      const allowedInput = await rl.question('  Allowed user IDs (comma-separated, blank = allow all): ');
      if (allowedInput.trim()) {
        telegramAllowedUsers = allowedInput.split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => !isNaN(n));
      }

      // Validate token and send test message
      console.log('  Verifying bot token...');
      try {
        const meRes = await fetch(`https://api.telegram.org/bot${telegramToken}/getMe`);
        const meData = await meRes.json() as { ok: boolean; result?: { first_name?: string; username?: string } };
        if (!meData.ok) throw new Error('Invalid token');
        const botName = meData.result?.username || meData.result?.first_name || 'bot';
        console.log(`  Bot @${botName} connected!`);

        // Send test message to each allowed user
        for (const userId of telegramAllowedUsers) {
          try {
            await fetch(`https://api.telegram.org/bot${telegramToken}/sendMessage`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ chat_id: userId, text: `Mineclaw setup complete. Bot @${botName} is ready.` }),
            });
            console.log(`  Test message sent to ${userId}`);
          } catch {
            console.log(`  Could not send test message to ${userId} (they may need to /start the bot first)`);
          }
        }
      } catch {
        console.log('  Warning: Could not verify bot token. Check the token and try again.');
        const retry = await rl.question('  Continue anyway? (Y/n): ');
        if (retry.trim().toLowerCase() === 'n') {
          telegramEnabled = false;
          telegramToken = '';
          telegramAllowedUsers = [];
        }
      }

      if (telegramToken) telegramEnabled = true;
    }

    // ── Write config ──
    const overrides: Record<string, unknown> = {
      gateway: {
        port: parseInt(port, 10) || 3100,
        ...(token.trim() ? { token: token.trim() } : {}),
      },
      agents: {
        default: 'main',
        list: [
          {
            id: 'main',
            displayName: 'Mineclaw',
            model: chosenModel,
            ...(chosenDef.id !== 'anthropic' ? { provider: chosenDef.id } : {}),
            systemPrompt: 'You are Mineclaw, a helpful personal AI assistant.',
            maxSteps: 10,
          },
        ],
      },
      providers: [
        {
          id: chosenDef.id,
          type: chosenDef.type,
          ...(chosenDef.baseURL ? { baseURL: chosenDef.baseURL } : {}),
        },
      ],
      ...(telegramEnabled ? {
        telegram: {
          enabled: true,
          token: telegramToken,
          ...(telegramAllowedUsers.length > 0 ? { allowedUsers: telegramAllowedUsers } : {}),
        },
      } : {}),
    };

    writeConfigFromSetup(overrides);

    // ── Summary ──
    console.log();
    console.log('  Setup complete!');
    console.log(`    Provider: ${chosenDef.id}`);
    console.log(`    Model: ${chosenModel}`);
    if (telegramEnabled) {
      console.log('    Telegram: enabled');
    }
    console.log(`    Config: ${configPath}`);
    console.log(`  Run \`mineclaw gateway\` to start.`);
    console.log();
  } finally {
    rl.close();
  }
}

function runNonInteractive(): void {
  const detected = detectProviders();

  // Pick first detected (non-OAuth) provider — no fallback
  let chosenDef: ProviderDef | undefined;
  for (let i = 0; i < PROVIDERS.length; i++) {
    if (detected.get(i) && !PROVIDERS[i].isOAuth) {
      chosenDef = PROVIDERS[i];
      break;
    }
  }

  if (!chosenDef) {
    console.error('No provider detected. Run `mineclaw init` in a terminal.');
    process.exit(1);
  }

  const overrides: Record<string, unknown> = {
    agents: {
      default: 'main',
      list: [
        {
          id: 'main',
          displayName: 'Mineclaw',
          model: chosenDef.defaultModel,
          ...(chosenDef.id !== 'anthropic' ? { provider: chosenDef.id } : {}),
          systemPrompt: 'You are Mineclaw, a helpful personal AI assistant.',
          maxSteps: 10,
        },
      ],
    },
    providers: [
      {
        id: chosenDef.id,
        type: chosenDef.type,
        ...(chosenDef.baseURL ? { baseURL: chosenDef.baseURL } : {}),
      },
    ],
  };

  writeConfigFromSetup(overrides);
}
