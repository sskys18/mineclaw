import { z } from 'zod';
import { tool } from 'ai';
import { getConfig } from '../config/loader.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('tool:browser');

let activeBrowserCount = 0;

export const browserTool = tool({
  description: 'Browse a web page using a headless browser. Can take screenshots, extract text, or interact with pages.',
  parameters: z.object({
    url: z.string().url().describe('URL to visit'),
    action: z.enum(['screenshot', 'text', 'html']).default('text').describe('What to extract from the page'),
    waitFor: z.number().optional().describe('Wait time in ms after page load (default: 2000)'),
  }),
  execute: async ({ url, action, waitFor = 2000 }) => {
    const cfg = getConfig();

    if (activeBrowserCount >= cfg.browser.maxInstances) {
      return { error: `Max browser instances (${cfg.browser.maxInstances}) reached. Try again later.` };
    }

    activeBrowserCount++;
    log.info({ url, action }, 'Browser action');

    try {
      const { chromium } = await import('playwright');
      const browser = await chromium.launch({ headless: true });

      try {
        const page = await browser.newPage();
        await page.goto(url, { timeout: cfg.browser.timeout, waitUntil: 'domcontentloaded' });

        if (waitFor > 0) {
          await page.waitForTimeout(Math.min(waitFor, 10000));
        }

        switch (action) {
          case 'screenshot': {
            const buffer = await page.screenshot({ fullPage: false });
            return {
              type: 'screenshot',
              data: buffer.toString('base64').slice(0, 100000),
              format: 'png',
              url,
            };
          }
          case 'html': {
            const html = await page.content();
            return { type: 'html', content: html.slice(0, 50000), url };
          }
          case 'text':
          default: {
            const text = await page.innerText('body');
            return { type: 'text', content: text.slice(0, 50000), url };
          }
        }
      } finally {
        await browser.close();
      }
    } catch (err) {
      log.error({ err, url }, 'Browser action failed');
      return { error: `Browser error: ${err instanceof Error ? err.message : String(err)}` };
    } finally {
      activeBrowserCount--;
    }
  },
});
