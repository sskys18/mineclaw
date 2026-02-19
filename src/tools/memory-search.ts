import { z } from 'zod';
import { tool } from 'ai';
import { searchMemory, getStats } from '../memory/manager.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('tool:memory');

export const memorySearchTool = tool({
  description: 'Search your long-term memory for relevant information from past conversations, documents, and notes.',
  parameters: z.object({
    query: z.string().describe('Search query - describe what you are looking for'),
    limit: z.number().optional().describe('Max results (default: 5)'),
    sourceType: z.string().optional().describe('Filter by source type: session, document, compressed_session'),
  }),
  execute: async ({ query, limit = 5, sourceType }) => {
    log.info({ query, limit }, 'Memory search');

    try {
      const results = await searchMemory({
        query,
        limit,
        sourceType,
      });

      return {
        results: results.map((r) => ({
          content: r.content,
          source: r.sourceId,
          type: r.sourceType,
          score: Math.round(r.score * 1000) / 1000,
          date: r.createdAt,
        })),
        count: results.length,
      };
    } catch (err) {
      log.error({ err }, 'Memory search failed');
      return { error: `Memory search failed: ${err instanceof Error ? err.message : String(err)}`, results: [] };
    }
  },
});
