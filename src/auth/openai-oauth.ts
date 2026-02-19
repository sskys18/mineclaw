import { randomBytes, createHash } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { openaiCredentialsPath } from '../infra/paths.js';

// Codex OAuth constants
const ISSUER = 'https://auth.openai.com';
const CLIENT_ID = 'app_EMoamEEZ73f0CkXaXp7hrann';
const SCOPES = 'openid profile email offline_access';
const DEFAULT_PORT = 1455;

// ── PKCE helpers ──

function generateCodeVerifier(): string {
  return randomBytes(32).toString('base64url');
}

function generateCodeChallenge(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url');
}

function generateState(): string {
  return randomBytes(32).toString('base64url');
}

// ── URL builder ──

function buildAuthorizeURL(codeChallenge: string, state: string, port: number): string {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: CLIENT_ID,
    scope: SCOPES,
    redirect_uri: `http://localhost:${port}/auth/callback`,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    id_token_add_organizations: 'true',
    codex_cli_simplified_flow: 'true',
    originator: 'codex_cli_rs',
  });
  return `${ISSUER}/oauth/authorize?${params.toString()}`;
}

// ── Callback server ──

function startCallbackServer(expectedState: string, port: number): Promise<{ code: string }> {
  return new Promise((resolve, reject) => {
    const server = createServer((req: IncomingMessage, res: ServerResponse) => {
      const url = new URL(req.url || '/', `http://localhost:${port}`);
      if (url.pathname !== '/auth/callback') {
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      const code = url.searchParams.get('code');
      const state = url.searchParams.get('state');
      const error = url.searchParams.get('error');

      if (error) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<html><body><h1>Authorization failed</h1><p>You can close this tab.</p></body></html>');
        server.close();
        reject(new Error(`OAuth error: ${error} — ${url.searchParams.get('error_description') || ''}`));
        return;
      }

      if (!code || state !== expectedState) {
        res.writeHead(400, { 'Content-Type': 'text/html' });
        res.end('<html><body><h1>Invalid callback</h1></body></html>');
        server.close();
        reject(new Error('Invalid callback: missing code or state mismatch'));
        return;
      }

      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><body><h1>Logged in!</h1><p>You can close this tab and return to the terminal.</p></body></html>');
      server.close();
      resolve({ code });
    });

    server.listen(port, '127.0.0.1', () => {
      // Server ready
    });

    server.on('error', (err) => {
      reject(new Error(`Failed to start callback server on port ${port}: ${err.message}`));
    });

    // Timeout after 2 minutes
    setTimeout(() => {
      server.close();
      reject(new Error('Login timed out waiting for callback'));
    }, 120_000);
  });
}

// ── Token exchange ──

interface TokenResponse {
  id_token: string;
  access_token: string;
  refresh_token?: string;
  token_type: string;
}

async function exchangeCode(code: string, codeVerifier: string, port: number): Promise<TokenResponse> {
  const res = await fetch(`${ISSUER}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: `http://localhost:${port}/auth/callback`,
      client_id: CLIENT_ID,
      code_verifier: codeVerifier,
    }).toString(),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Token exchange failed (${res.status}): ${body}`);
  }

  return res.json() as Promise<TokenResponse>;
}

async function exchangeForApiKey(idToken: string): Promise<string> {
  const res = await fetch(`${ISSUER}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
      client_id: CLIENT_ID,
      requested_token: 'openai-api-key',
      subject_token: idToken,
      subject_token_type: 'urn:ietf:params:oauth:token-type:id_token',
    }).toString(),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`API key exchange failed (${res.status}): ${body}`);
  }

  const data = await res.json() as { api_key?: string; access_token?: string };
  const apiKey = data.api_key || data.access_token;
  if (!apiKey) throw new Error('No API key in token exchange response');
  return apiKey;
}

// ── Full login flow ──

export async function login(): Promise<{ apiKey: string }> {
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = generateCodeChallenge(codeVerifier);
  const state = generateState();
  const port = DEFAULT_PORT;

  const authorizeURL = buildAuthorizeURL(codeChallenge, state, port);

  // Start callback server before opening browser
  const callbackPromise = startCallbackServer(state, port);

  // Open browser
  console.log('Opening browser for login...');
  console.log(`If the browser does not open, visit:\n  ${authorizeURL}\n`);

  try {
    const { exec } = await import('node:child_process');
    const cmd = process.platform === 'darwin'
      ? `open "${authorizeURL}"`
      : `xdg-open "${authorizeURL}"`;
    exec(cmd, () => {
      // ignore errors — user can copy URL manually
    });
  } catch {
    // Browser open is best-effort
  }

  // Wait for callback
  const { code } = await callbackPromise;

  // Exchange code for tokens
  console.log('Exchanging authorization code...');
  const tokens = await exchangeCode(code, codeVerifier, port);

  // Try exchanging id_token for a permanent OpenAI API key
  let apiKey: string;
  try {
    console.log('Obtaining API key...');
    apiKey = await exchangeForApiKey(tokens.id_token);
  } catch {
    // Token exchange not available — use access_token as bearer token
    console.log('API key exchange unavailable, using access token directly.');
    apiKey = tokens.access_token;
  }

  // Save credentials
  saveCredentials({
    apiKey,
    refreshToken: tokens.refresh_token,
    obtainedAt: new Date().toISOString(),
  });

  return { apiKey };
}

// ── Credential storage ──

export interface OpenAICredentials {
  apiKey: string;
  refreshToken?: string;
  obtainedAt: string;
}

export function saveCredentials(data: OpenAICredentials): void {
  const filePath = openaiCredentialsPath();
  const dir = dirname(filePath);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
}

export function loadCredentials(): OpenAICredentials | null {
  const filePath = openaiCredentialsPath();
  try {
    const raw = readFileSync(filePath, 'utf-8');
    const data = JSON.parse(raw) as OpenAICredentials;
    if (data.apiKey) return data;
    return null;
  } catch {
    return null;
  }
}
