import { createServer, type Server } from 'node:http';
import express from 'express';
import { WebSocketServer } from 'ws';
import { existsSync } from 'node:fs';
import { loadConfig, getConfig, writeDefaultConfig } from '../config/loader.js';
import { ensureDataDirs, configFilePath } from '../infra/paths.js';
import { runInteractiveSetup } from '../config/setup.js';
import { initLogger, createSubLogger } from '../infra/logger.js';
import { registerMethods } from './rpc-router.js';
import { getFoundationMethods } from './rpc-methods.js';
import { createHttpRouter } from './http-api.js';
import { createOpenAICompatRouter } from './openai-compat.js';
import { handleWebSocketConnection } from './ws-handler.js';
import { serveControlUi } from './control-ui.js';
import { startConfigReloader, stopConfigReloader } from './config-reload.js';
import { initProvidersFromConfig } from '../providers/registry.js';
import { registerChannel } from '../channels/registry.js';
import { startAllChannels, stopAllChannels } from '../channels/manager.js';
import { TelegramAdapter } from '../telegram/adapter.js';
import { registerTools } from '../agents/tool-registry.js';
import { bashTool } from '../tools/bash.js';
import { browserTool } from '../tools/browser.js';
import { webFetchTool } from '../tools/web-fetch.js';
import { memorySearchTool } from '../tools/memory-search.js';
import { channelSendTool } from '../tools/channel-send.js';
import { loadSkills } from '../skills/loader.js';
import { loadHooks } from '../hooks/loader.js';
import { dispatchHookEvent } from '../hooks/registry.js';
import { startCronService, stopCronService } from '../cron/service.js';
import { initMemoryDb, closeMemoryDb } from '../memory/schema.js';
import { compressOldSessions } from '../memory/compressor.js';
import { version } from '../version.js';

const log = createSubLogger('gateway');

let httpServer: Server | null = null;
let wss: WebSocketServer | null = null;
let healthPingInterval: ReturnType<typeof setInterval> | null = null;
let tickInterval: ReturnType<typeof setInterval> | null = null;
let compressionTimeout: ReturnType<typeof setTimeout> | null = null;
let compressionInterval: ReturnType<typeof setInterval> | null = null;

export interface GatewayOptions {
  configPath?: string;
  logLevel?: string;
}

export async function startGateway(opts: GatewayOptions = {}): Promise<void> {
  // Initialize
  initLogger(opts.logLevel || 'info');
  ensureDataDirs();

  // First-run setup: prompt interactively or write defaults
  const cfgPath = opts.configPath || configFilePath();
  if (!existsSync(cfgPath)) {
    if (process.stdin.isTTY) {
      await runInteractiveSetup();
    } else {
      writeDefaultConfig(cfgPath);
    }
  }

  const cfg = loadConfig(opts.configPath);
  const { host, port } = cfg.gateway;

  log.info({ version }, 'Starting Mineclaw gateway');

  // Initialize providers from config + env vars
  initProvidersFromConfig(cfg.providers);

  // Register tools
  registerTools({
    bash: bashTool,
    browser: browserTool,
    web_fetch: webFetchTool,
    memory_search: memorySearchTool,
    channel_send: channelSendTool,
  });

  // Load skills and hooks
  loadSkills();
  loadHooks();

  // Initialize memory database
  if (cfg.memory.enabled) {
    initMemoryDb();
  }

  // Register all RPC methods
  registerMethods(getFoundationMethods());

  // Create Express app
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.disable('x-powered-by');

  // Mount HTTP API routes
  app.use('/api', createHttpRouter());

  // Mount OpenAI-compatible API
  app.use(createOpenAICompatRouter());

  // Serve web panel UI
  serveControlUi(app);

  // Redirect root to UI
  app.get('/', (_req, res) => res.redirect('/ui'));

  // Create HTTP server
  httpServer = createServer(app);

  // Create WebSocket server on same HTTP server
  wss = new WebSocketServer({
    server: httpServer,
    path: '/ws',
    maxPayload: cfg.gateway.maxPayload,
  });

  wss.on('connection', handleWebSocketConnection);

  // Start listening
  await new Promise<void>((resolve, reject) => {
    httpServer!.listen(port, host, () => {
      log.info({ host, port }, `Gateway listening on ${host}:${port}`);
      resolve();
    });
    httpServer!.on('error', reject);
  });

  // Start config hot-reload watcher
  startConfigReloader();

  // Start healthcheck pinging if configured
  const pingUrl = cfg.gateway.healthcheckPingUrl || process.env.HEALTHCHECK_PING_URL;
  if (pingUrl) {
    startHealthPing(pingUrl, cfg.gateway.healthcheckIntervalMs);
  }

  // Start channels (Telegram, etc.)
  if (cfg.telegram.enabled) {
    registerChannel(new TelegramAdapter());
  }
  await startAllChannels();

  // Start cron service
  startCronService();

  // Schedule session compression (if memory is enabled)
  if (cfg.memory.enabled) {
    const runCompression = async () => {
      try {
        const count = await compressOldSessions();
        if (count > 0) log.info({ count }, 'Session compression completed');
      } catch (err) {
        log.error({ err }, 'Session compression failed');
      }
    };
    // Run once after 5 minutes (let startup settle), then daily
    compressionTimeout = setTimeout(() => {
      runCompression();
      compressionInterval = setInterval(runCompression, 24 * 60 * 60 * 1000);
    }, 5 * 60 * 1000);
  }

  // Fire boot hook
  dispatchHookEvent('boot', { timestamp: new Date().toISOString() });

  // Start tick interval for keep-alive
  tickInterval = setInterval(() => {
    // Tick events handled by ws-handler heartbeat
  }, cfg.gateway.tickIntervalMs);

  // Graceful shutdown
  const shutdown = async () => {
    log.info('Shutting down gateway...');
    stopCronService();
    await stopAllChannels();
    closeMemoryDb();
    stopConfigReloader();
    if (healthPingInterval) clearInterval(healthPingInterval);
    if (tickInterval) clearInterval(tickInterval);
    if (compressionTimeout) clearTimeout(compressionTimeout);
    if (compressionInterval) clearInterval(compressionInterval);
    if (wss) {
      for (const client of wss.clients) {
        client.close(1001, 'Server shutting down');
      }
      wss.close();
    }
    if (httpServer) {
      httpServer.close();
    }
    log.info('Gateway shut down');
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

function startHealthPing(url: string, intervalMs: number): void {
  const ping = async () => {
    try {
      await fetch(url, { method: 'GET', signal: AbortSignal.timeout(10000) });
      log.debug('Healthcheck ping sent');
    } catch (err) {
      log.warn({ err }, 'Healthcheck ping failed');
    }
  };

  // Ping immediately, then on interval
  ping();
  healthPingInterval = setInterval(ping, intervalMs);
  log.info({ url, intervalMs }, 'Healthcheck ping started');
}

export async function stopGateway(): Promise<void> {
  stopConfigReloader();
  if (healthPingInterval) clearInterval(healthPingInterval);
  if (tickInterval) clearInterval(tickInterval);
  if (wss) wss.close();
  if (httpServer) httpServer.close();
}
