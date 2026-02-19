import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { writeConfigFromSetup } from './loader.js';

interface ProviderOption {
  id: string;
  type: 'anthropic' | 'openai' | 'google' | 'ollama';
  envKey?: string;
  defaultModel: string;
}

const PROVIDERS: ProviderOption[] = [
  { id: 'anthropic', type: 'anthropic', envKey: 'ANTHROPIC_API_KEY', defaultModel: 'claude-sonnet-4-20250514' },
  { id: 'openai', type: 'openai', envKey: 'OPENAI_API_KEY', defaultModel: 'gpt-4o' },
  { id: 'google', type: 'google', envKey: 'GOOGLE_GENERATIVE_AI_API_KEY', defaultModel: 'gemini-2.0-flash' },
  { id: 'ollama', type: 'ollama', defaultModel: 'llama3.2' },
];

function detectKeys(): string[] {
  return PROVIDERS
    .filter((p) => p.envKey && process.env[p.envKey])
    .map((p) => p.envKey!);
}

async function ask(rl: ReturnType<typeof createInterface>, prompt: string, fallback: string): Promise<string> {
  const answer = (await rl.question(prompt)).trim();
  return answer || fallback;
}

export async function runInteractiveSetup(): Promise<void> {
  const rl = createInterface({ input: stdin, output: stdout });

  try {
    stdout.write('\n Mineclaw — First-time setup\n\n');

    // Show detected API keys
    const detected = detectKeys();
    if (detected.length > 0) {
      stdout.write(` Detected API keys: ${detected.join(', ')}\n\n`);
    }

    // Provider selection
    stdout.write(' AI provider:\n');
    for (let i = 0; i < PROVIDERS.length; i++) {
      const p = PROVIDERS[i];
      const tag = p.envKey && process.env[p.envKey] ? ' (detected)' : '';
      stdout.write(`   [${i + 1}] ${p.id}${tag}\n`);
    }

    // Find first detected provider for default, fallback to 1
    const detectedIdx = PROVIDERS.findIndex((p) => p.envKey && process.env[p.envKey]);
    const defaultChoice = detectedIdx >= 0 ? detectedIdx + 1 : 1;
    const choiceRaw = await ask(rl, ` Choice (${defaultChoice}): `, String(defaultChoice));
    const choiceNum = parseInt(choiceRaw, 10);
    const providerIdx = choiceNum >= 1 && choiceNum <= PROVIDERS.length ? choiceNum - 1 : defaultChoice - 1;
    const provider = PROVIDERS[providerIdx];

    stdout.write('\n');

    // Model
    const model = await ask(rl, ` Default model (${provider.defaultModel}): `, provider.defaultModel);

    // Port
    const portStr = await ask(rl, ' Gateway port (3100): ', '3100');
    const port = parseInt(portStr, 10) || 3100;

    // Auth token
    const token = (await rl.question(' Auth token (blank = open access): ')).trim() || undefined;

    // Telegram
    const hasTgToken = !!process.env.TELEGRAM_BOT_TOKEN;
    const tgDefault = hasTgToken ? 'Y' : 'N';
    const tgPrompt = hasTgToken
      ? ` Enable Telegram? (${tgDefault}/n): `
      : ` Enable Telegram? (y/${tgDefault}): `;
    const tgAnswer = await ask(rl, tgPrompt, tgDefault);
    const enableTelegram = tgAnswer.toLowerCase() === 'y';

    stdout.write('\n');

    // Build overrides
    const overrides: Record<string, unknown> = {
      gateway: {
        port,
        ...(token ? { token } : {}),
      },
      agents: {
        default: 'main',
        list: [
          {
            id: 'main',
            displayName: 'Mineclaw',
            model,
            systemPrompt: 'You are Mineclaw, a helpful personal AI assistant.',
            maxSteps: 10,
          },
        ],
      },
      telegram: { enabled: enableTelegram },
    };

    writeConfigFromSetup(overrides);
  } finally {
    rl.close();
  }
}
