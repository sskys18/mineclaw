import { LitElement, html, css } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { GatewayClient } from '../gateway-client.js';

@customElement('mc-status-view')
export class StatusView extends LitElement {
  static styles = css`
    :host { display: block; padding: 16px; }
    h2 { font-size: 18px; margin-bottom: 16px; }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
      gap: 12px;
    }
    .card {
      background: var(--surface, #1a1a1a);
      border: 1px solid var(--border, #2a2a2a);
      border-radius: 8px;
      padding: 16px;
    }
    .card-title {
      font-size: 12px;
      color: var(--text-muted, #888);
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 8px;
    }
    .card-value {
      font-size: 24px;
      font-weight: 700;
    }
    .card-detail {
      font-size: 12px;
      color: var(--text-muted, #888);
      margin-top: 4px;
    }
    .methods {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 12px;
    }
    .method {
      background: var(--surface-hover, #242424);
      border-radius: 4px;
      padding: 2px 8px;
      font-size: 11px;
      font-family: var(--mono, monospace);
      color: var(--text-muted, #888);
    }
    button {
      background: var(--primary, #6366f1);
      color: white;
      border: none;
      border-radius: 6px;
      padding: 8px 16px;
      cursor: pointer;
      font-size: 13px;
      margin-top: 16px;
    }
  `;

  @property({ attribute: false }) client!: GatewayClient;
  @state() private status: Record<string, unknown> | null = null;

  async connectedCallback() {
    super.connectedCallback();
    await this.loadStatus();
  }

  render() {
    if (!this.status) return html`<div>Loading...</div>`;

    const uptime = this.status.uptime as number || 0;
    const mem = this.status.memory as { heapUsed: number; rss: number } || {};
    const methods = this.status.methods as string[] || [];

    return html`
      <h2>System Status</h2>
      <div class="grid">
        <div class="card">
          <div class="card-title">Version</div>
          <div class="card-value">${this.status.version || '?'}</div>
        </div>
        <div class="card">
          <div class="card-title">Uptime</div>
          <div class="card-value">${this.formatUptime(uptime)}</div>
        </div>
        <div class="card">
          <div class="card-title">Memory (Heap)</div>
          <div class="card-value">${this.formatBytes(mem.heapUsed || 0)}</div>
          <div class="card-detail">RSS: ${this.formatBytes(mem.rss || 0)}</div>
        </div>
        <div class="card">
          <div class="card-title">Connections</div>
          <div class="card-value">${this.status.connections || 0}</div>
        </div>
      </div>
      <h3 style="margin-top: 24px; font-size: 14px; color: var(--text-muted)">RPC Methods (${methods.length})</h3>
      <div class="methods">
        ${methods.map(m => html`<span class="method">${m}</span>`)}
      </div>
      <button @click=${this.loadStatus}>Refresh</button>
    `;
  }

  private async loadStatus() {
    try {
      this.status = await this.client.call<Record<string, unknown>>('status');
    } catch (err) {
      console.error('Failed to load status:', err);
    }
  }

  private formatUptime(seconds: number): string {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
  }

  private formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
}
