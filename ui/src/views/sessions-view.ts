import { LitElement, html, css } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { GatewayClient } from '../gateway-client.js';
import type { Session } from '../types.js';

@customElement('mc-sessions-view')
export class SessionsView extends LitElement {
  static styles = css`
    :host { display: block; padding: 16px; }
    h2 { font-size: 18px; margin-bottom: 16px; }
    .sessions { display: flex; flex-direction: column; gap: 8px; }
    .session {
      background: var(--surface, #1a1a1a);
      border: 1px solid var(--border, #2a2a2a);
      border-radius: 8px;
      padding: 12px 16px;
      cursor: pointer;
      transition: background 0.15s;
    }
    .session:hover { background: var(--surface-hover, #242424); }
    .session-key {
      font-family: var(--mono, monospace);
      font-size: 13px;
      color: var(--accent, #22d3ee);
    }
    .session-meta {
      font-size: 12px;
      color: var(--text-muted, #888);
      margin-top: 4px;
    }
    .empty { color: var(--text-muted, #888); text-align: center; padding: 32px; }
    .actions { display: flex; gap: 8px; margin-top: 8px; }
    button {
      background: var(--surface, #1a1a1a);
      border: 1px solid var(--border, #2a2a2a);
      border-radius: 6px;
      padding: 4px 10px;
      color: var(--text-muted, #888);
      font-size: 12px;
      cursor: pointer;
    }
    button:hover { color: var(--text, #e0e0e0); background: var(--surface-hover, #242424); }
    button.danger:hover { color: var(--error, #ef4444); }
  `;

  @property({ attribute: false }) client!: GatewayClient;
  @state() private sessions: Session[] = [];

  async connectedCallback() {
    super.connectedCallback();
    await this.loadSessions();
  }

  render() {
    return html`
      <h2>Sessions</h2>
      ${this.sessions.length === 0 ? html`
        <div class="empty">No sessions yet</div>
      ` : html`
        <div class="sessions">
          ${this.sessions.map(s => html`
            <div class="session">
              <div class="session-key">${s.title || s.key}</div>
              <div class="session-meta">
                ${s.agentId} &middot; ${s.messageCount} messages &middot;
                ${new Date(s.updatedAt).toLocaleString()}
              </div>
              <div class="actions">
                <button @click=${() => this.resetSession(s.key)} class="danger">Reset</button>
              </div>
            </div>
          `)}
        </div>
      `}
    `;
  }

  private async loadSessions() {
    try {
      const result = await this.client.call<{ sessions: Session[] }>('sessions.list');
      this.sessions = result.sessions;
    } catch (err) {
      console.error('Failed to load sessions:', err);
    }
  }

  private async resetSession(key: string) {
    try {
      await this.client.call('sessions.reset', { sessionKey: key });
      await this.loadSessions();
    } catch (err) {
      console.error('Failed to reset session:', err);
    }
  }
}
