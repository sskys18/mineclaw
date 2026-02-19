import { css } from 'lit';

export const sharedStyles = css`
  :host {
    display: block;
    font-family: var(--font, -apple-system, system-ui, sans-serif);
    color: var(--text, #e0e0e0);
  }

  .card {
    background: var(--surface, #1a1a1a);
    border: 1px solid var(--border, #2a2a2a);
    border-radius: var(--radius, 8px);
    padding: 16px;
  }

  .btn {
    background: var(--primary, #6366f1);
    color: white;
    border: none;
    border-radius: var(--radius, 8px);
    padding: 8px 16px;
    cursor: pointer;
    font-size: 14px;
    transition: background 0.15s;
  }

  .btn:hover {
    background: var(--primary-hover, #818cf8);
  }

  .btn-secondary {
    background: var(--surface, #1a1a1a);
    border: 1px solid var(--border, #2a2a2a);
    color: var(--text, #e0e0e0);
  }

  .btn-secondary:hover {
    background: var(--surface-hover, #242424);
  }

  .input {
    background: var(--surface, #1a1a1a);
    border: 1px solid var(--border, #2a2a2a);
    border-radius: var(--radius, 8px);
    padding: 8px 12px;
    color: var(--text, #e0e0e0);
    font-size: 14px;
    width: 100%;
  }

  .input:focus {
    outline: none;
    border-color: var(--primary, #6366f1);
  }

  .muted {
    color: var(--text-muted, #888);
  }

  .mono {
    font-family: var(--mono, monospace);
  }
`;
