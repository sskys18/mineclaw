import type { SearchResult } from './hybrid-search.js';
import { getConfig } from '../config/loader.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('reranker');

// Rerank search results using Gemini Flash for relevance scoring
export async function rerankResults(
  query: string,
  results: SearchResult[],
  topK = 5,
): Promise<SearchResult[]> {
  const cfg = getConfig();
  if (!cfg.memory.reranker?.enabled || results.length <= 1) {
    return results.slice(0, topK);
  }

  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!apiKey) {
    log.debug('No Google API key for reranking, returning original order');
    return results.slice(0, topK);
  }

  try {
    const model = cfg.memory.reranker.model || 'gemini-2.0-flash';

    // Build reranking prompt
    const documents = results.slice(0, 20).map((r, i) => ({
      index: i,
      content: r.content.slice(0, 500),
    }));

    const prompt = `Given the query: "${query}"

Rank the following documents by relevance to the query. Return ONLY a JSON array of document indices ordered from most to least relevant.

Documents:
${documents.map((d) => `[${d.index}] ${d.content}`).join('\n\n')}

Return format: [3, 1, 0, 2, ...]`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0, maxOutputTokens: 200 },
        }),
        signal: AbortSignal.timeout(15000),
      },
    );

    if (!response.ok) {
      log.warn({ status: response.status }, 'Reranker API call failed');
      return results.slice(0, topK);
    }

    const data = await response.json() as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';

    // Parse the ranked indices
    const match = text.match(/\[[\d,\s]+\]/);
    if (!match) {
      log.debug('Failed to parse reranker response');
      return results.slice(0, topK);
    }

    const indices: number[] = JSON.parse(match[0]);
    const reranked: SearchResult[] = [];

    for (const idx of indices) {
      if (idx >= 0 && idx < results.length && !reranked.includes(results[idx])) {
        reranked.push(results[idx]);
      }
      if (reranked.length >= topK) break;
    }

    // Add any missing results
    for (const r of results) {
      if (!reranked.includes(r)) reranked.push(r);
      if (reranked.length >= topK) break;
    }

    log.debug({ original: results.slice(0, 5).map((r) => r.id), reranked: reranked.map((r) => r.id) }, 'Results reranked');
    return reranked;
  } catch (err) {
    log.warn({ err }, 'Reranking failed, returning original order');
    return results.slice(0, topK);
  }
}
