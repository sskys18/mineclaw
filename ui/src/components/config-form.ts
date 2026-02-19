import { LitElement, html, css } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';

@customElement('mc-config-form')
export class ConfigForm extends LitElement {
  static styles = css`
    :host { display: block; }
    .form { display: flex; flex-direction: column; gap: 12px; }
    .field { display: flex; flex-direction: column; gap: 4px; }
    label {
      font-size: 12px;
      color: var(--text-muted, #888);
      font-weight: 600;
    }
    textarea, input {
      background: var(--surface, #1a1a1a);
      border: 1px solid var(--border, #2a2a2a);
      border-radius: 6px;
      padding: 8px;
      color: var(--text, #e0e0e0);
      font-family: var(--mono, monospace);
      font-size: 13px;
    }
    textarea { min-height: 300px; resize: vertical; }
    textarea:focus, input:focus { outline: none; border-color: var(--primary, #6366f1); }
  `;

  @property() value = '';
  @state() private editValue = '';

  updated(changed: Map<string, unknown>) {
    if (changed.has('value') && !this.editValue) {
      this.editValue = this.value;
    }
  }

  render() {
    return html`
      <div class="form">
        <div class="field">
          <label>Configuration (JSON5)</label>
          <textarea
            .value=${this.editValue || this.value}
            @input=${(e: Event) => { this.editValue = (e.target as HTMLTextAreaElement).value; }}
          ></textarea>
        </div>
      </div>
    `;
  }

  getValue(): string {
    return this.editValue || this.value;
  }
}
