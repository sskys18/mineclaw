import type { MineclawConfig, BindingConfig } from '../config/types.js';

export function listBindings(config: MineclawConfig): BindingConfig[] {
  return config.routing.bindings;
}

export function addBinding(config: MineclawConfig, binding: BindingConfig): void {
  config.routing.bindings.push(binding);
}
