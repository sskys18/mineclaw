import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { GatewayClient } from './gateway-client.js';
import './components/nav-bar.js';
import './components/status-bar.js';
import './views/chat-view.js';
import './views/sessions-view.js';
import './views/config-view.js';
import './views/agents-view.js';
import './views/cron-view.js';
import './views/status-view.js';

type View = 'chat' | 'sessions' | 'config' | 'agents' | 'cron' | 'status';

@customElement('mineclaw-app')
export class MineclawApp extends LitElement {
  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      height: 100vh;
      background: var(--bg, #0f0f0f);
      color: var(--text, #e0e0e0);
    }
    .layout {
      display: flex;
      flex: 1;
      overflow: hidden;
    }
    .main {
      flex: 1;
      overflow: auto;
    }
  `;

  @state() private currentView: View = 'chat';
  @state() private connected = false;

  private client: GatewayClient;

  constructor() {
    super();
    const wsUrl = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
    this.client = new GatewayClient(wsUrl);
  }

  connectedCallback() {
    super.connectedCallback();
    this.client.on('_connected', () => { this.connected = true; });
    this.client.on('_disconnected', () => { this.connected = false; });
    this.client.connect();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.client.disconnect();
  }

  render() {
    return html`
      <mc-nav-bar
        .currentView=${this.currentView}
        .connected=${this.connected}
        @navigate=${(e: CustomEvent) => { this.currentView = e.detail; }}
      ></mc-nav-bar>
      <div class="layout">
        <div class="main">
          ${this.renderView()}
        </div>
      </div>
      <mc-status-bar .connected=${this.connected}></mc-status-bar>
    `;
  }

  private renderView() {
    switch (this.currentView) {
      case 'chat':
        return html`<mc-chat-view .client=${this.client}></mc-chat-view>`;
      case 'sessions':
        return html`<mc-sessions-view .client=${this.client}></mc-sessions-view>`;
      case 'config':
        return html`<mc-config-view .client=${this.client}></mc-config-view>`;
      case 'agents':
        return html`<mc-agents-view .client=${this.client}></mc-agents-view>`;
      case 'cron':
        return html`<mc-cron-view .client=${this.client}></mc-cron-view>`;
      case 'status':
        return html`<mc-status-view .client=${this.client}></mc-status-view>`;
    }
  }
}
