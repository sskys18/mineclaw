import { getConfig } from '../config/loader.js';

// Exponential decay scoring
// score = base_score * 2^(-age_days / half_life)
// With default half_life of 30 days:
//   - 0 days old → 1.0x
//   - 30 days old → 0.5x
//   - 60 days old → 0.25x
//   - 90 days old → 0.125x

export function applyDecayScore(createdAt: string, halfLifeDays?: number): number {
  const cfg = getConfig();
  const halfLife = halfLifeDays ?? cfg.memory.decayHalfLifeDays;

  const created = new Date(createdAt).getTime();
  const now = Date.now();
  const ageDays = (now - created) / (1000 * 60 * 60 * 24);

  if (ageDays <= 0) return 1.0;

  return Math.pow(2, -ageDays / halfLife);
}

export function decayMultiplier(ageDays: number, halfLifeDays: number): number {
  if (ageDays <= 0) return 1.0;
  return Math.pow(2, -ageDays / halfLifeDays);
}
