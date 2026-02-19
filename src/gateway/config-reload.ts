import { watch, type FSWatcher } from 'chokidar';
import { reloadConfig } from '../config/loader.js';
import { getConfigPath } from '../config/paths.js';
import { broadcastEvent } from './event-stream.js';
import { createSubLogger, auditLog } from '../infra/logger.js';

const log = createSubLogger('config-reload');

let watcher: FSWatcher | null = null;

export function startConfigReloader(): void {
  const configPath = getConfigPath();

  watcher = watch(configPath, {
    ignoreInitial: true,
    awaitWriteFinish: { stabilityThreshold: 500, pollInterval: 100 },
  });

  watcher.on('change', () => {
    log.info('Config file changed, reloading...');
    try {
      const cfg = reloadConfig();
      auditLog({ event: 'config_reload', details: { agents: cfg.agents.list.length } });
      broadcastEvent('config.changed', { timestamp: new Date().toISOString() });
      log.info('Config reloaded successfully');
    } catch (err) {
      log.error({ err }, 'Failed to reload config');
    }
  });

  log.info({ path: configPath }, 'Watching config file for changes');
}

export function stopConfigReloader(): void {
  if (watcher) {
    watcher.close();
    watcher = null;
  }
}
