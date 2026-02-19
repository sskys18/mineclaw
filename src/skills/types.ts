export interface SkillDefinition {
  id: string;
  name: string;
  description: string;
  version: string;
  triggers?: string[];
  systemPromptAddition?: string;
  tools?: Record<string, unknown>;
}
