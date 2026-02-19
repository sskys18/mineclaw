import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { marked } from 'marked';

@customElement('mc-markdown')
export class MarkdownRender extends LitElement {
  static styles = css`
    :host { display: block; }
    .md {
      font-size: 14px;
      line-height: 1.6;
    }
    .md p { margin: 0.5em 0; }
    .md pre {
      background: var(--bg, #0f0f0f);
      padding: 12px;
      border-radius: 6px;
      overflow-x: auto;
    }
    .md code {
      font-family: var(--mono, monospace);
      font-size: 13px;
    }
    .md :not(pre) > code {
      background: var(--surface-hover, #242424);
      padding: 2px 6px;
      border-radius: 4px;
    }
    .md ul, .md ol { padding-left: 1.5em; }
    .md blockquote {
      border-left: 3px solid var(--primary, #6366f1);
      padding-left: 12px;
      color: var(--text-muted, #888);
    }
    .md a { color: var(--accent, #22d3ee); }
    .md h1, .md h2, .md h3 { margin-top: 1em; margin-bottom: 0.5em; }
    .md table { border-collapse: collapse; width: 100%; }
    .md th, .md td {
      border: 1px solid var(--border, #2a2a2a);
      padding: 6px 10px;
      text-align: left;
    }
  `;

  @property() content = '';

  render() {
    const rendered = marked.parse(this.content, { async: false }) as string;
    return html`<div class="md">${unsafeHTML(rendered)}</div>`;
  }
}
