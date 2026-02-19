import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { pairedDevicesPath } from '../infra/paths.js';
import { getDeviceIdentity, verifySignature } from './device-identity.js';
import { createSubLogger, auditLog } from '../infra/logger.js';
import { generateId } from '../shared/utils.js';

const log = createSubLogger('pairing');

export interface PairedDevice {
  id: string;
  publicKey: string;
  fingerprint: string;
  displayName: string;
  role: 'operator' | 'node';
  pairedAt: string;
  lastSeen?: string;
}

interface PairingRequest {
  id: string;
  deviceId: string;
  publicKey: string;
  displayName: string;
  requestedAt: string;
  expiresAt: string;
}

const pendingRequests = new Map<string, PairingRequest>();

export function loadPairedDevices(): PairedDevice[] {
  const path = pairedDevicesPath();
  if (!existsSync(path)) return [];
  try {
    return JSON.parse(readFileSync(path, 'utf-8'));
  } catch {
    return [];
  }
}

function savePairedDevices(devices: PairedDevice[]): void {
  writeFileSync(pairedDevicesPath(), JSON.stringify(devices, null, 2));
}

export function isPairedDevice(publicKey: string): PairedDevice | null {
  const devices = loadPairedDevices();
  return devices.find((d) => d.publicKey === publicKey) || null;
}

export function requestPairing(params: {
  deviceId: string;
  publicKey: string;
  displayName: string;
}): string {
  const requestId = generateId(16);
  const request: PairingRequest = {
    id: requestId,
    deviceId: params.deviceId,
    publicKey: params.publicKey,
    displayName: params.displayName,
    requestedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(), // 5 min expiry
  };

  pendingRequests.set(requestId, request);
  log.info({ requestId, deviceId: params.deviceId }, 'Pairing requested');
  auditLog({ event: 'pairing_request', details: { deviceId: params.deviceId, displayName: params.displayName } });

  return requestId;
}

export function approvePairing(requestId: string, role: 'operator' | 'node' = 'operator'): PairedDevice {
  const request = pendingRequests.get(requestId);
  if (!request) throw new Error('Pairing request not found or expired');

  if (new Date(request.expiresAt) < new Date()) {
    pendingRequests.delete(requestId);
    throw new Error('Pairing request expired');
  }

  const device: PairedDevice = {
    id: request.deviceId,
    publicKey: request.publicKey,
    fingerprint: request.deviceId,
    displayName: request.displayName,
    role,
    pairedAt: new Date().toISOString(),
  };

  const devices = loadPairedDevices();
  // Remove existing device with same ID
  const filtered = devices.filter((d) => d.id !== device.id);
  filtered.push(device);
  savePairedDevices(filtered);

  pendingRequests.delete(requestId);
  log.info({ deviceId: device.id, role }, 'Device paired');
  auditLog({ event: 'pairing_approved', details: { deviceId: device.id, role } });

  return device;
}

export function revokePairing(deviceId: string): boolean {
  const devices = loadPairedDevices();
  const filtered = devices.filter((d) => d.id !== deviceId);
  if (filtered.length === devices.length) return false;

  savePairedDevices(filtered);
  log.info({ deviceId }, 'Device pairing revoked');
  auditLog({ event: 'pairing_revoked', details: { deviceId } });
  return true;
}

export function listPendingRequests(): PairingRequest[] {
  // Clean expired
  const now = new Date();
  for (const [id, req] of pendingRequests) {
    if (new Date(req.expiresAt) < now) pendingRequests.delete(id);
  }
  return [...pendingRequests.values()];
}
