export type HookEvent =
  | 'session.start'
  | 'session.end'
  | 'session.reset'
  | 'message.sent'
  | 'message.received'
  | 'agent.start'
  | 'agent.complete'
  | 'config.changed'
  | 'boot';

export interface HookDefinition {
  id: string;
  name: string;
  description: string;
  events: HookEvent[];
  handler: (event: HookEvent, data: unknown) => Promise<void> | void;
}
