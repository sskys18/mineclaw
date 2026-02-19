import { configFilePath } from '../infra/paths.js';

export function getConfigPath(): string {
  return process.env.MINECLAW_CONFIG || configFilePath();
}
