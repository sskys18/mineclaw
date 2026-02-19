import type { LanguageModel } from 'ai';
import type { AgentConfig } from '../config/types.js';
import { resolveModel } from '../providers/create-model.js';
import { ProviderError } from '../shared/errors.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('model-select');

export function selectModel(agentConfig: AgentConfig): LanguageModel {
  const candidates = [agentConfig.model, ...(agentConfig.fallbackModels || [])];

  for (const modelSpec of candidates) {
    try {
      const model = resolveModel(modelSpec);
      log.debug({ model: modelSpec, agent: agentConfig.id }, 'Model selected');
      return model;
    } catch (err) {
      log.warn({ model: modelSpec, err }, 'Model selection failed, trying fallback');
    }
  }

  throw new ProviderError(
    `No available model for agent ${agentConfig.id}. Tried: ${candidates.join(', ')}`,
  );
}
