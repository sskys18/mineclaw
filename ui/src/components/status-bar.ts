import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';

@customElement('mc-status-bar')
export class StatusBar extends LitElement {
  static styles = css`
    :host {
      display: flex;
      align-items: center;
      background: var(--surface, #1a1a1a);
      border-top: 1px solid var(--border, #2a2a2a);
      padding: 0 16px;
      height: 28px;
      font-size: 11px;
      color: var(--text-muted, #888);
      gap: 16px;
    }
    .spacer { flex: 1; }
  `;

  @property({ type: Boolean }) connected = false;

  render() {
    return html`
      <span>${this.connected ? 'Connected' : 'Disconnected'}</span>
      <span class="spacer"></span>
      <span>Mineclaw v0.1.0</span>
    `;
  }
}
