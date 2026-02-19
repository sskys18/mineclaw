import { LitElement, html, css } from 'lit';
import { customElement, property, state, query } from 'lit/decorators.js';
import type { GatewayClient } from '../gateway-client.js';
import type { ChatEvent, Message } from '../types.js';
import '../components/message-bubble.js';
import '../components/tool-display.js';

@customElement('mc-chat-view')
export class ChatView extends LitElement {
  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    .messages {
      flex: 1;
      overflow-y: auto;
      padding: 16px;
    }
    .input-area {
      display: flex;
      gap: 8px;
      padding: 12px 16px;
      background: var(--surface, #1a1a1a);
      border-top: 1px solid var(--border, #2a2a2a);
    }
    textarea {
      flex: 1;
      background: var(--bg, #0f0f0f);
      border: 1px solid var(--border, #2a2a2a);
      border-radius: 8px;
      padding: 10px 14px;
      color: var(--text, #e0e0e0);
      font-size: 14px;
      font-family: inherit;
      resize: none;
      max-height: 120px;
    }
    textarea:focus { outline: none; border-color: var(--primary, #6366f1); }
    button {
      background: var(--primary, #6366f1);
      color: white;
      border: none;
      border-radius: 8px;
      padding: 10px 20px;
      cursor: pointer;
      font-size: 14px;
    }
    button:hover { background: var(--primary-hover, #818cf8); }
    button:disabled { opacity: 0.5; cursor: default; }
    .streaming-text {
      max-width: 80%;
      padding: 10px 14px;
      border-radius: 12px;
      font-size: 14px;
      line-height: 1.5;
      background: var(--surface, #1a1a1a);
      border: 1px solid var(--border, #2a2a2a);
      border-bottom-left-radius: 4px;
      white-space: pre-wrap;
      word-wrap: break-word;
    }
    .empty {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100%;
      color: var(--text-muted, #888);
    }
  `;

  @property({ attribute: false }) client!: GatewayClient;
  @state() private messages: Message[] = [];
  @state() private streamingText = '';
  @state() private loading = false;
  @state() private sessionKey = 'agent:main:main';
  @query('.messages') private messagesEl!: HTMLElement;

  private cleanup?: () => void;

  connectedCallback() {
    super.connectedCallback();
    this.cleanup = this.client?.on('chat', (payload) => {
      this.handleChatEvent(payload as ChatEvent);
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.cleanup?.();
  }

  render() {
    return html`
      <div class="messages">
        ${this.messages.length === 0 && !this.streamingText ? html`
          <div class="empty">Send a message to start chatting</div>
        ` : ''}
        ${this.messages.map(m => html`
          <mc-message-bubble .role=${m.role} .content=${m.content}></mc-message-bubble>
        `)}
        ${this.streamingText ? html`
          <div class="streaming-text">${this.streamingText}</div>
        ` : ''}
      </div>
      <div class="input-area">
        <textarea
          rows="1"
          placeholder="Type a message..."
          @keydown=${this.handleKeydown}
        ></textarea>
        <button ?disabled=${this.loading} @click=${this.send}>Send</button>
      </div>
    `;
  }

  private handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      this.send();
    }
  }

  private async send() {
    const textarea = this.shadowRoot?.querySelector('textarea');
    const message = textarea?.value.trim();
    if (!message || this.loading) return;

    textarea!.value = '';
    this.messages = [...this.messages, { role: 'user', content: message }];
    this.loading = true;
    this.streamingText = '';
    this.scrollToBottom();

    try {
      const result = await this.client.call<{ requestId: string; sessionKey: string }>('chat.send', {
        message,
        sessionKey: this.sessionKey,
      });
      this.sessionKey = result.sessionKey;
    } catch (err) {
      this.messages = [...this.messages, { role: 'assistant', content: `Error: ${err}` }];
      this.loading = false;
    }
  }

  private handleChatEvent(event: ChatEvent) {
    switch (event.type) {
      case 'chunk':
        this.streamingText += event.delta || '';
        this.scrollToBottom();
        break;
      case 'tool-call':
        this.streamingText += `\n[${event.toolName}]\n`;
        break;
      case 'complete':
        if (this.streamingText) {
          this.messages = [...this.messages, { role: 'assistant', content: this.streamingText }];
        }
        this.streamingText = '';
        this.loading = false;
        this.scrollToBottom();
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
  }

  private scrollToBottom() {
    requestAnimationFrame(() => {
      if (this.messagesEl) {
        this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
      }
    });
  }
}
