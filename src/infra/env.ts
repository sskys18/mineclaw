export function envStr(key: string, fallback = ''): string {
  return process.env[key]?.trim() || fallback;
}

export function envInt(key: string, fallback: number): number {
  const raw = process.env[key]?.trim();
  if (!raw) return fallback;
  const parsed = parseInt(raw, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

export function envBool(key: string, fallback = false): boolean {
  const raw = process.env[key]?.trim().toLowerCase();
  if (!raw) return fallback;
  return raw === '1' || raw === 'true' || raw === 'yes';
}

export function requireEnv(key: string): string {
  const value = process.env[key]?.trim();
  if (!value) throw new Error(`Required environment variable ${key} is not set`);
  return value;
}
