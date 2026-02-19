import { z } from 'zod';
import { tool } from 'ai';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('tool:web-fetch');

export const webFetchTool = tool({
  description: 'Fetch a URL and return its content. Extracts readable text from HTML pages using Readability.',
  parameters: z.object({
    url: z.string().url().describe('URL to fetch'),
    raw: z.boolean().optional().describe('Return raw HTML instead of extracted text'),
  }),
  execute: async ({ url, raw = false }) => {
    log.info({ url }, 'Fetching URL');

    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mineclaw/0.1 (AI Assistant)',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(30000),
        redirect: 'follow',
      });

      if (!response.ok) {
        return { error: `HTTP ${response.status}: ${response.statusText}`, url };
      }

      const contentType = response.headers.get('content-type') || '';
      const text = await response.text();

      // If JSON, return as-is
      if (contentType.includes('json')) {
        return { type: 'json', content: text.slice(0, 50000), url };
      }

      // If raw requested or not HTML, return raw
      if (raw || !contentType.includes('html')) {
        return { type: 'raw', content: text.slice(0, 50000), url };
      }

      // Extract readable content
      try {
        const { JSDOM } = await import('jsdom');
        const { Readability } = await import('@mozilla/readability');
        const dom = new JSDOM(text, { url });
        const reader = new Readability(dom.window.document);
        const article = reader.parse();

        if (article) {
          return {
            type: 'article',
            title: article.title,
            content: article.textContent?.slice(0, 50000) || '',
            url,
          };
        }
      } catch {
        // Readability failed, fall through to raw
      }

      return { type: 'html', content: text.slice(0, 50000), url };
    } catch (err) {
      log.error({ err, url }, 'Fetch failed');
      return { error: `Fetch error: ${err instanceof Error ? err.message : String(err)}`, url };
    }
  },
});
