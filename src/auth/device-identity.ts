import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { generateKeyPairSync, createHash, sign, verify } from 'node:crypto';
import { deviceIdentityPath } from '../infra/paths.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('device-identity');

export interface DeviceIdentity {
  id: string;
  publicKey: string;
  privateKey: string;
  fingerprint: string;
  createdAt: string;
}

let cachedIdentity: DeviceIdentity | null = null;

export function getDeviceIdentity(): DeviceIdentity {
  if (cachedIdentity) return cachedIdentity;

  const path = deviceIdentityPath();
  if (existsSync(path)) {
    const data = JSON.parse(readFileSync(path, 'utf-8'));
    cachedIdentity = data;
    return data;
  }

  return generateDeviceIdentity();
}

export function generateDeviceIdentity(): DeviceIdentity {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  // SHA-256 fingerprint of the public key
  const fingerprint = createHash('sha256')
    .update(publicKey)
    .digest('hex');

  const identity: DeviceIdentity = {
    id: fingerprint.slice(0, 16),
    publicKey,
    privateKey,
    fingerprint,
    createdAt: new Date().toISOString(),
  };

  // Save to disk
  const path = deviceIdentityPath();
  const dir = dirname(path);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(path, JSON.stringify(identity, null, 2), { mode: 0o600 });

  log.info({ id: identity.id, fingerprint: fingerprint.slice(0, 16) }, 'Device identity generated');
  cachedIdentity = identity;
  return identity;
}

export function signMessage(data: string): string {
  const identity = getDeviceIdentity();
  const signature = sign(null, Buffer.from(data), identity.privateKey);
  return signature.toString('base64');
}

export function verifySignature(data: string, signature: string, publicKey: string): boolean {
  try {
    return verify(null, Buffer.from(data), publicKey, Buffer.from(signature, 'base64'));
  } catch {
    return false;
  }
}
