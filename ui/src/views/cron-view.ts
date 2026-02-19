import { LitElement, html, css } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { GatewayClient } from '../gateway-client.js';

@customElement('mc-cron-view')
export class CronView extends LitElement {
  static styles = css`
    :host { display: block; padding: 16px; }
    h2 { font-size: 18px; margin-bottom: 16px; }
    .empty { color: var(--text-muted, #888); text-align: center; padding: 32px; }
    .jobs { display: flex; flex-direction: column; gap: 8px; }
    .job {
      background: var(--surface, #1a1a1a);
      border: 1px solid var(--border, #2a2a2a);
      border-radius: 8px;
      padding: 12px 16px;
    }
    .job-id { font-weight: 600; }
    .job-schedule {
      font-family: var(--mono, monospace);
      font-size: 12px;
      color: var(--accent, #22d3ee);
    }
    .job-prompt {
      font-size: 13px;
      color: var(--text-muted, #888);
      margin-top: 4px;
    }
  `;

  @property({ attribute: false }) client!: GatewayClient;
  @state() private jobs: Array<{ id: string; schedule: string; prompt: string; enabled: boolean }> = [];

  async connectedCallback() {
    super.connectedCallback();
    await this.loadJobs();
  }

  render() {
    return html`
      <h2>Cron Jobs</h2>
      ${this.jobs.length === 0 ? html`
        <div class="empty">No cron jobs configured</div>
      ` : html`
        <div class="jobs">
          ${this.jobs.map(j => html`
            <div class="job">
              <div class="job-id">${j.id} ${j.enabled ? '' : '(disabled)'}</div>
              <div class="job-schedule">${j.schedule}</div>
              <div class="job-prompt">${j.prompt}</div>
            </div>
          `)}
        </div>
      `}
    `;
  }

  private async loadJobs() {
    try {
      const result = await this.client.call<{ jobs: typeof this.jobs }>('cron.list');
      this.jobs = result.jobs;
    } catch (err) {
      console.error('Failed to load cron jobs:', err);
    }
  }
}
