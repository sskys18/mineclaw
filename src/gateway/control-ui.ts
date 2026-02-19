import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import express, { type Express } from 'express';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('control-ui');

export function serveControlUi(app: Express): void {
  // Serve built UI assets from ui/dist/
  const uiDistPath = resolve(process.cwd(), 'ui', 'dist');

  if (!existsSync(uiDistPath)) {
    log.warn({ path: uiDistPath }, 'Web panel UI not built. Run `bun run ui:build` to build.');
    // Serve a placeholder
    app.get('/ui', (_req, res) => {
      res.send(`<!DOCTYPE html><html><body>
        <h1>Mineclaw Web Panel</h1>
        <p>UI not built. Run <code>bun run ui:build</code> first.</p>
      </body></html>`);
    });
    return;
  }

  app.use('/ui', express.static(uiDistPath));

  // SPA fallback
  app.get('/ui/*', (_req, res) => {
    res.sendFile(resolve(uiDistPath, 'index.html'));
  });

  log.info('Web panel UI mounted at /ui');
}
