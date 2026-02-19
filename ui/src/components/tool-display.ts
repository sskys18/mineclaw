import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';

@customElement('mc-tool-display')
export class ToolDisplay extends LitElement {
  static styles = css`
    :host {
      display: block;
      margin: 4px 0;
    }
    .tool {
      background: var(--surface, #1a1a1a);
      border: 1px solid var(--border, #2a2a2a);
      border-radius: 6px;
      padding: 8px 12px;
      font-size: 12px;
      font-family: var(--mono, monospace);
    }
    .tool-name {
      color: var(--accent, #22d3ee);
      font-weight: 600;
    }
    .tool-args {
      color: var(--text-muted, #888);
      margin-top: 4px;
      max-height: 100px;
      overflow: auto;
    }
  `;

  @property() toolName = '';
  @property() args: unknown = null;

  render() {
    return html`
      <div class="tool">
        <span class="tool-name">${this.toolName}</span>
        ${this.args ? html`
          <div class="tool-args">${JSON.stringify(this.args, null, 2)}</div>
        ` : ''}
      </div>
    `;
  }
}
