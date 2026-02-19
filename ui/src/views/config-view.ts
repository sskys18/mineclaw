import { LitElement, html, css } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { GatewayClient } from '../gateway-client.js';

@customElement('mc-config-view')
export class ConfigView extends LitElement {
  static styles = css`
    :host { display: block; padding: 16px; }
    h2 { font-size: 18px; margin-bottom: 16px; }
    .editor {
      background: var(--surface, #1a1a1a);
      border: 1px solid var(--border, #2a2a2a);
      border-radius: 8px;
      padding: 16px;
    }
    pre {
      font-family: var(--mono, monospace);
      font-size: 13px;
      line-height: 1.5;
      overflow: auto;
      max-height: 70vh;
      white-space: pre-wrap;
    }
    .actions {
      display: flex;
      gap: 8px;
      margin-top: 12px;
    }
    button {
      background: var(--primary, #6366f1);
      color: white;
      border: none;
      border-radius: 6px;
      padding: 8px 16px;
      cursor: pointer;
      font-size: 13px;
    }
    button:hover { opacity: 0.9; }
    button.secondary {
      background: var(--surface, #1a1a1a);
      border: 1px solid var(--border, #2a2a2a);
      color: var(--text, #e0e0e0);
    }
    .status {
      font-size: 12px;
      color: var(--success, #22c55e);
      margin-top: 8px;
    }
  `;

  @property({ attribute: false }) client!: GatewayClient;
  @state() private config = '';
  @state() private statusMsg = '';

  async connectedCallback() {
    super.connectedCallback();
    await this.loadConfig();
  }

  render() {
    return html`
      <h2>Configuration</h2>
      <div class="editor">
        <pre>${this.config}</pre>
      </div>
      <div class="actions">
        <button @click=${this.reload}>Reload Config</button>
        <button class="secondary" @click=${this.loadConfig}>Refresh</button>
      </div>
      ${this.statusMsg ? html`<div class="status">${this.statusMsg}</div>` : ''}
    `;
  }

  private async loadConfig() {
    try {
      const result = await this.client.call('config.get');
      this.config = JSON.stringify(result, null, 2);
    } catch (err) {
      console.error('Failed to load config:', err);
    }
  }

  private async reload() {
    try {
      await this.client.call('config.reload');
      this.statusMsg = 'Config reloaded!';
      await this.loadConfig();
      setTimeout(() => { this.statusMsg = ''; }, 3000);
    } catch (err) {
      this.statusMsg = `Error: ${err}`;
    }
  }
}
