import { getConfig } from '../config/loader.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('embeddings');

export async function generateEmbedding(text: string): Promise<number[]> {
  const cfg = getConfig();
  const provider = cfg.memory.embeddingProvider;

  try {
    if (provider === 'openai') {
      return await openaiEmbed(text, cfg.memory.embeddingModel);
    }
    return await ollamaEmbed(text, cfg.memory.ollamaModel);
  } catch (err) {
    // Fallback to Ollama if OpenAI fails
    if (provider === 'openai') {
      log.warn({ err }, 'OpenAI embedding failed, falling back to Ollama');
      try {
        return await ollamaEmbed(text, cfg.memory.ollamaModel);
      } catch (fallbackErr) {
        log.error({ err: fallbackErr }, 'Fallback Ollama embedding also failed');
        throw fallbackErr;
      }
    }
    throw err;
  }
}

export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  // Batch embedding for efficiency
  return Promise.all(texts.map((t) => generateEmbedding(t)));
}

async function openaiEmbed(text: string, model: string): Promise<number[]> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('OPENAI_API_KEY not set');

  const response = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      input: text.slice(0, 8000), // Token limit safety
      model,
    }),
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) {
    throw new Error(`OpenAI embedding API error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json() as { data: Array<{ embedding: number[] }> };
  return data.data[0].embedding;
}

async function ollamaEmbed(text: string, model: string): Promise<number[]> {
  const baseUrl = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';

  const response = await fetch(`${baseUrl}/api/embeddings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt: text.slice(0, 8000),
    }),
    signal: AbortSignal.timeout(60000),
  });

  if (!response.ok) {
    throw new Error(`Ollama embedding error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json() as { embedding: number[] };
  return data.embedding;
}
