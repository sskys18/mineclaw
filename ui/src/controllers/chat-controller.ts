import type { ReactiveController, ReactiveControllerHost } from 'lit';
import type { GatewayClient } from '../gateway-client.js';
import type { ChatEvent, Message } from '../types.js';

export class ChatController implements ReactiveController {
  host: ReactiveControllerHost;
  client: GatewayClient;

  messages: Message[] = [];
  streamingText = '';
  loading = false;
  sessionKey = 'agent:main:main';

  private cleanup?: () => void;

  constructor(host: ReactiveControllerHost, client: GatewayClient) {
    this.host = host;
    this.client = client;
    host.addController(this);
  }

  hostConnected() {
    this.cleanup = this.client.on('chat', (payload) => {
      this.handleEvent(payload as ChatEvent);
    });
  }

  hostDisconnected() {
    this.cleanup?.();
  }

  async send(message: string) {
    if (!message.trim() || this.loading) return;

    this.messages = [...this.messages, { role: 'user', content: message }];
    this.loading = true;
    this.streamingText = '';
    this.host.requestUpdate();

    try {
      const result = await this.client.call<{ requestId: string; sessionKey: string }>('chat.send', {
        message,
        sessionKey: this.sessionKey,
      });
      this.sessionKey = result.sessionKey;
    } catch (err) {
      this.messages = [...this.messages, { role: 'assistant', content: `Error: ${err}` }];
      this.loading = false;
      this.host.requestUpdate();
    }
  }

  async abort(requestId: string) {
    await this.client.call('chat.abort', { requestId });
  }

  async newSession() {
    this.messages = [];
    this.streamingText = '';
    this.sessionKey = 'agent:main:main';
    this.host.requestUpdate();
  }

  private handleEvent(event: ChatEvent) {
    switch (event.type) {
      case 'chunk':
        this.streamingText += event.delta || '';
        break;
      case 'complete':
        if (this.streamingText) {
          this.messages = [...this.messages, { role: 'assistant', content: this.streamingText }];
        }
        this.streamingText = '';
        this.loading = false;
        break;
      case 'error':
        this.messages = [...this.messages, {
          role: 'assistant',
          content: `Error: ${event.error?.message || 'Unknown error'}`,
        }];
        this.streamingText = '';
        this.loading = false;
        break;
    }
    this.host.requestUpdate();
  }
}
