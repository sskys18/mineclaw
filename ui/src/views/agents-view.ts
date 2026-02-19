import { LitElement, html, css } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { GatewayClient } from '../gateway-client.js';

interface AgentSummary {
  id: string;
  displayName?: string;
  model: string;
}

@customElement('mc-agents-view')
export class AgentsView extends LitElement {
  static styles = css`
    :host { display: block; padding: 16px; }
    h2 { font-size: 18px; margin-bottom: 16px; }
    .agents { display: flex; flex-direction: column; gap: 8px; }
    .agent {
      background: var(--surface, #1a1a1a);
      border: 1px solid var(--border, #2a2a2a);
      border-radius: 8px;
      padding: 12px 16px;
    }
    .agent-name {
      font-size: 15px;
      font-weight: 600;
    }
    .agent-id {
      font-family: var(--mono, monospace);
      font-size: 12px;
      color: var(--accent, #22d3ee);
    }
    .agent-model {
      font-size: 12px;
      color: var(--text-muted, #888);
      margin-top: 4px;
    }
    .empty { color: var(--text-muted, #888); text-align: center; padding: 32px; }
  `;

  @property({ attribute: false }) client!: GatewayClient;
  @state() private agents: AgentSummary[] = [];

  async connectedCallback() {
    super.connectedCallback();
    await this.loadAgents();
  }

  render() {
    return html`
      <h2>Agents</h2>
      ${this.agents.length === 0 ? html`
        <div class="empty">No agents configured</div>
      ` : html`
        <div class="agents">
          ${this.agents.map(a => html`
            <div class="agent">
              <div class="agent-name">${a.displayName || a.id}</div>
              <div class="agent-id">${a.id}</div>
              <div class="agent-model">Model: ${a.model}</div>
            </div>
          `)}
        </div>
      `}
    `;
  }

  private async loadAgents() {
    try {
      const result = await this.client.call<{ agents: AgentSummary[] }>('agent.list');
      this.agents = result.agents;
    } catch (err) {
      console.error('Failed to load agents:', err);
    }
  }
}
