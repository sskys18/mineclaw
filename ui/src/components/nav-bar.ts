import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';

@customElement('mc-nav-bar')
export class NavBar extends LitElement {
  static styles = css`
    :host {
      display: flex;
      align-items: center;
      background: var(--surface, #1a1a1a);
      border-bottom: 1px solid var(--border, #2a2a2a);
      padding: 0 16px;
      height: 48px;
      gap: 4px;
    }
    .brand {
      font-weight: 700;
      font-size: 16px;
      margin-right: 24px;
      color: var(--primary, #6366f1);
    }
    .nav-item {
      padding: 8px 14px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 13px;
      color: var(--text-muted, #888);
      transition: all 0.15s;
      border: none;
      background: none;
    }
    .nav-item:hover {
      color: var(--text, #e0e0e0);
      background: var(--surface-hover, #242424);
    }
    .nav-item.active {
      color: var(--text, #e0e0e0);
      background: var(--surface-hover, #242424);
    }
    .spacer { flex: 1; }
    .status {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--error, #ef4444);
    }
    .status.connected {
      background: var(--success, #22c55e);
    }
  `;

  @property() currentView = 'chat';
  @property({ type: Boolean }) connected = false;

  private views = [
    { id: 'chat', label: 'Chat' },
    { id: 'sessions', label: 'Sessions' },
    { id: 'agents', label: 'Agents' },
    { id: 'config', label: 'Config' },
    { id: 'cron', label: 'Cron' },
    { id: 'status', label: 'Status' },
  ];

  render() {
    return html`
      <span class="brand">Mineclaw</span>
      ${this.views.map(v => html`
        <button
          class="nav-item ${v.id === this.currentView ? 'active' : ''}"
          @click=${() => this.dispatchEvent(new CustomEvent('navigate', { detail: v.id }))}
        >${v.label}</button>
      `)}
      <span class="spacer"></span>
      <span class="status ${this.connected ? 'connected' : ''}"></span>
    `;
  }
}
