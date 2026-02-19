import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getDataDir } from '../infra/paths.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('tls');

export interface TlsCert {
  cert: string;
  key: string;
}

export function ensureSelfSignedCert(): TlsCert {
  const tlsDir = resolve(getDataDir(), 'state', 'tls');
  const certPath = resolve(tlsDir, 'cert.pem');
  const keyPath = resolve(tlsDir, 'key.pem');

  if (existsSync(certPath) && existsSync(keyPath)) {
    return {
      cert: readFileSync(certPath, 'utf-8'),
      key: readFileSync(keyPath, 'utf-8'),
    };
  }

  if (!existsSync(tlsDir)) mkdirSync(tlsDir, { recursive: true });

  log.info('Generating self-signed TLS certificate');

  try {
    execSync(
      `openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 ` +
      `-keyout "${keyPath}" -out "${certPath}" -days 3650 -nodes ` +
      `-subj "/CN=mineclaw-gateway"`,
      { stdio: 'pipe' },
    );
  } catch (err) {
    log.error({ err }, 'Failed to generate TLS certificate');
    throw new Error('Failed to generate self-signed certificate. Is openssl installed?');
  }

  return {
    cert: readFileSync(certPath, 'utf-8'),
    key: readFileSync(keyPath, 'utf-8'),
  };
}
