#!/usr/bin/env bun
import 'dotenv/config';
import { Command } from 'commander';
import { version } from './version.js';

const program = new Command();

program
  .name('mineclaw')
  .description('Personal AI assistant')
  .version(version);

program
  .command('gateway')
  .description('Start the gateway server')
  .option('-p, --port <port>', 'Port number')
  .option('-H, --host <host>', 'Host to bind to')
  .option('-c, --config <path>', 'Config file path')
  .option('-l, --log-level <level>', 'Log level', 'info')
  .action(async (opts) => {
    if (opts.port) process.env.MINECLAW_PORT = opts.port;
    if (opts.host) process.env.MINECLAW_HOST = opts.host;

    // Pre-check port availability (Bun throws uncatchable errors on EADDRINUSE)
    const portNum = parseInt(opts.port || process.env.MINECLAW_PORT || '3100', 10);
    const host = opts.host || process.env.MINECLAW_HOST || '0.0.0.0';
    const { connect } = await import('node:net');
    const inUse = await new Promise<boolean>((resolve) => {
      const sock = connect(portNum, host === '0.0.0.0' ? '127.0.0.1' : host);
      sock.once('connect', () => { sock.destroy(); resolve(true); });
      sock.once('error', () => resolve(false));
      sock.setTimeout(2000, () => { sock.destroy(); resolve(false); });
    });
    if (inUse) {
      console.error(`Error: Port ${portNum} is already in use.`);
      console.error('  Kill the existing process or use: mineclaw gateway -p <other-port>');
      process.exit(1);
    }

    const { startGateway } = await import('./gateway/server.js');
    try {
      await startGateway({ configPath: opts.config, logLevel: opts.logLevel });
    } catch (err: unknown) {
      console.error(`Error: ${err instanceof Error ? err.message : err}`);
      process.exit(1);
    }
  });

program
  .command('init')
  .description('Interactive setup wizard')
  .option('-d, --dir <path>', 'Data directory')
  .option('--no-auth', 'Skip OAuth login flows')
  .action(async (opts) => {
    if (opts.dir) process.env.MINECLAW_DATA_DIR = opts.dir;
    const { ensureDataDirs } = await import('./infra/paths.js');
    const { initLogger } = await import('./infra/logger.js');
    initLogger();
    ensureDataDirs();
    const { runInit } = await import('./config/setup.js');
    await runInit({ skipAuth: !opts.auth });
  });

program
  .command('config')
  .description('Show current config')
  .option('-c, --config <path>', 'Config file path')
  .action(async (opts) => {
    const { loadConfig } = await import('./config/loader.js');
    const { initLogger } = await import('./infra/logger.js');
    initLogger('warn');
    const cfg = loadConfig(opts.config);
    console.log(JSON.stringify(cfg, null, 2));
  });

program
  .command('health')
  .description('Check gateway health')
  .option('-u, --url <url>', 'Gateway URL', 'http://localhost:3100')
  .action(async (opts) => {
    try {
      const res = await fetch(`${opts.url}/api/health`);
      const data = await res.json();
      console.log(JSON.stringify(data, null, 2));
    } catch (err) {
      console.error(`Failed to connect: ${err}`);
      process.exit(1);
    }
  });

program
  .command('status')
  .description('Get gateway status')
  .option('-u, --url <url>', 'Gateway URL', 'http://localhost:3100')
  .option('-t, --token <token>', 'Auth token')
  .action(async (opts) => {
    try {
      const headers: Record<string, string> = {};
      const token = opts.token || process.env.MINECLAW_TOKEN;
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(`${opts.url}/api/status`, { headers });
      const data = await res.json();
      console.log(JSON.stringify(data, null, 2));
    } catch (err) {
      console.error(`Failed to connect: ${err}`);
      process.exit(1);
    }
  });

program
  .command('send')
  .description('Send a chat message via RPC')
  .argument('<message>', 'Message to send')
  .option('-u, --url <url>', 'Gateway WebSocket URL', 'ws://localhost:3100/ws')
  .option('-t, --token <token>', 'Auth token')
  .option('-a, --agent <id>', 'Agent ID', 'main')
  .action(async (message, opts) => {
    const WebSocket = (await import('ws')).default;
    const token = opts.token || process.env.MINECLAW_TOKEN;
    const url = token ? `${opts.url}?token=${token}` : opts.url;
    const ws = new WebSocket(url);

    ws.on('open', () => {
      // Send chat message
      ws.send(JSON.stringify({
        type: 'req',
        id: '1',
        method: 'chat.send',
        params: { message, agentId: opts.agent },
      }));
    });

    ws.on('message', (data: Buffer) => {
      const frame = JSON.parse(data.toString());
      if (frame.type === 'hello-ok') return;
      if (frame.type === 'event' && frame.event === 'chat') {
        const evt = frame.payload;
        if (evt.type === 'chunk' && evt.delta) {
          process.stdout.write(evt.delta);
        } else if (evt.type === 'complete') {
          process.stdout.write('\n');
          ws.close();
        } else if (evt.type === 'error') {
          console.error('\nError:', evt.error?.message);
          ws.close();
          process.exit(1);
        }
      } else if (frame.type === 'res' && !frame.ok) {
        console.error('Error:', frame.error?.message);
        ws.close();
        process.exit(1);
      }
    });

    ws.on('error', (err) => {
      console.error(`Connection error: ${err.message}`);
      process.exit(1);
    });
  });

program
  .command('pair')
  .description('Request device pairing')
  .option('-u, --url <url>', 'Gateway WebSocket URL', 'ws://localhost:3100/ws')
  .option('-t, --token <token>', 'Auth token')
  .option('-n, --name <name>', 'Display name for this device', 'CLI Device')
  .action(async (opts) => {
    const { getDeviceIdentity } = await import('./auth/device-identity.js');
    const { ensureDataDirs } = await import('./infra/paths.js');
    ensureDataDirs();
    const identity = getDeviceIdentity();

    console.log(`Device ID: ${identity.id}`);
    console.log(`Fingerprint: ${identity.fingerprint.slice(0, 16)}...`);

    const WebSocket = (await import('ws')).default;
    const token = opts.token || process.env.MINECLAW_TOKEN;
    const url = token ? `${opts.url}?token=${token}` : opts.url;
    const ws = new WebSocket(url);

    ws.on('open', () => {
      ws.send(JSON.stringify({
        type: 'req',
        id: '1',
        method: 'device.pair.request',
        params: {
          deviceId: identity.id,
          publicKey: identity.publicKey,
          displayName: opts.name,
        },
      }));
    });

    ws.on('message', (data: Buffer) => {
      const frame = JSON.parse(data.toString());
      if (frame.type === 'hello-ok') return;
      if (frame.type === 'res') {
        if (frame.ok) {
          console.log(`Pairing requested. Request ID: ${frame.payload?.requestId}`);
          console.log('Approve this request from the web panel or an operator device.');
        } else {
          console.error('Pairing failed:', frame.error?.message);
        }
        ws.close();
      }
    });

    ws.on('error', (err) => {
      console.error(`Connection error: ${err.message}`);
      process.exit(1);
    });
  });

program
  .command('login')
  .description('Log in via OpenAI (Codex) OAuth to get an API key from your ChatGPT subscription')
  .action(async () => {
    const { ensureDataDirs } = await import('./infra/paths.js');
    ensureDataDirs();
    const { login } = await import('./auth/openai-oauth.js');
    try {
      await login();
      console.log('Logged in. API key stored at ~/.mineclaw/state/auth/openai.json');
    } catch (err) {
      console.error('Login failed:', err instanceof Error ? err.message : err);
      process.exit(1);
    }
  });

program
  .command('backup')
  .description('Run backup')
  .option('-d, --dir <path>', 'Data directory')
  .action(async (opts) => {
    const { execSync } = await import('node:child_process');
    const { resolve } = await import('node:path');
    const scriptPath = resolve(import.meta.dirname || __dirname, '..', 'scripts', 'backup.sh');
    const dataDir = opts.dir || process.env.MINECLAW_DATA_DIR || '';
    try {
      const args = dataDir ? `"${dataDir}"` : '';
      execSync(`bash "${scriptPath}" ${args}`, { stdio: 'inherit' });
    } catch (err) {
      console.error('Backup failed:', err instanceof Error ? err.message : err);
      process.exit(1);
    }
  });

program.parse();
