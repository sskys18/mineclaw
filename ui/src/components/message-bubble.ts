import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';

@customElement('mc-message-bubble')
export class MessageBubble extends LitElement {
  static styles = css`
    :host {
      display: block;
      margin: 8px 0;
    }
    .bubble {
      max-width: 80%;
      padding: 10px 14px;
      border-radius: 12px;
      font-size: 14px;
      line-height: 1.5;
      word-wrap: break-word;
      white-space: pre-wrap;
    }
    .user {
      margin-left: auto;
      background: var(--primary, #6366f1);
      color: white;
      border-bottom-right-radius: 4px;
    }
    .assistant {
      margin-right: auto;
      background: var(--surface, #1a1a1a);
      border: 1px solid var(--border, #2a2a2a);
      border-bottom-left-radius: 4px;
    }
    .label {
      font-size: 11px;
      color: var(--text-muted, #888);
      margin-bottom: 4px;
    }
    .user-wrap { display: flex; justify-content: flex-end; }
    .assistant-wrap { display: flex; justify-content: flex-start; }
    pre {
      background: var(--bg, #0f0f0f);
      padding: 8px;
      border-radius: 6px;
      overflow-x: auto;
      font-family: var(--mono, monospace);
      font-size: 13px;
    }
    code {
      font-family: var(--mono, monospace);
      font-size: 13px;
    }
  `;

  @property() role: 'user' | 'assistant' | 'system' = 'user';
  @property() content = '';

  render() {
    const wrap = this.role === 'user' ? 'user-wrap' : 'assistant-wrap';
    return html`
      <div class=${wrap}>
        <div class="bubble ${this.role}">
          ${this.content}
        </div>
      </div>
    `;
  }
}
