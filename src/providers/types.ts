import type { LanguageModel } from 'ai';
import type { ProviderConfig } from '../config/types.js';

export interface ProviderEntry {
  config: ProviderConfig;
  createModel: (modelId: string) => LanguageModel;
}
