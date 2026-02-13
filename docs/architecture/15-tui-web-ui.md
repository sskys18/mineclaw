# Terminal UI & Web Control Panel

## Terminal UI (TUI)

### Overview

The TUI provides an **interactive terminal chat interface** for direct interaction with agents. It supports real-time streaming, session management, command input, and overlay panels.

**Directory**: `src/tui/`

### Architecture

```
+-------------------+
|  TUI Application  |
|  (tui.ts)         |
+--------+----------+
         |
    +----+----+----+
    |         |    |
+---v---+ +---v--+ +---v--------+
| Chat  | | Cmds | | Overlays   |
| Stream| | Input| | (status,   |
| Render| | Hist | |  panels)   |
+-------+ +------+ +------------+
```

### Key Files

| File | Purpose |
|------|---------|
| `tui.ts` | Main TUI application |
| `commands.ts` | TUI command handling |
| `gateway-chat.ts` | Gateway-based chat UI |
| `tui-command-handlers.ts` | Command handlers |
| `tui-event-handlers.ts` | Event handlers |
| `tui-session-actions.ts` | Session management |
| `tui-stream-assembler.ts` | Stream assembly |
| `tui-status-summary.ts` | Status display |
| `tui-overlays.ts` | Overlay UI components |
| `tui-waiting.ts` | Wait/loading indicator |
| `tui-input-history.ts` | Input history (arrow keys) |
| `tui-local-shell.ts` | Local shell integration |
| `theme/` | UI theming |
| `components/` | Reusable UI components |

### Capabilities

- Real-time message streaming with token-by-token rendering
- Command input with history (up/down arrows)
- Session switching and management
- Status bar with connection info
- Overlay panels (help, settings, sessions)
- Window/pane layout management
- Theme support (dark/light)

---

## Terminal Output

**Directory**: `src/terminal/`

### Key Files

| File | Purpose |
|------|---------|
| `ansi.ts` | ANSI escape sequence handling |
| `links.ts` | Hyperlink rendering (OSC 8) |
| `table.ts` | Table formatting |
| `prompt-style.ts` | Prompt styling |
| `progress-line.ts` | Progress bar rendering |
| `palette.ts` | Color palette |
| `theme.ts` | Theme management |
| `stream-writer.ts` | Streaming output writer |
| `restore.ts` | Terminal state restoration |

---

## Web Control Panel

### Overview

The web control panel is a **browser-based dashboard** for managing OpenClaw. Built with Lit (web components) and Vite.

**Directory**: `ui/`
**Tech Stack**: Lit 3.x, Vite 7.x, TypeScript, DOMPurify, Marked

### Architecture

```
+-------------------+     HTTP/WS      +-------------------+
|  Web Browser      | <------------->  |  Gateway Server   |
|                   |                  |  (control-ui.ts)  |
|  Lit Components   |                  +-------------------+
|  - Chat View      |
|  - Config Panel   |
|  - Session List   |
|  - Agent Manager  |
|  - Node Manager   |
+-------------------+
```

### Project Structure

```
ui/
├── src/
│   └── ui/
│       ├── components/    # Reusable Lit components
│       ├── controllers/   # Business logic controllers
│       ├── views/         # Page-level views
│       ├── chat/          # Chat-specific components
│       ├── types/         # TypeScript types
│       └── data/          # Data management
├── package.json           # Lit, Vite, DOMPurify, Marked
└── vitest.config.ts       # Browser-based Playwright tests
```

### Key Dependencies

| Package | Purpose |
|---------|---------|
| `lit` | Web components framework |
| `vite` | Build tool and dev server |
| `marked` | Markdown rendering |
| `dompurify` | HTML sanitization (XSS prevention) |
| `@noble/ed25519` | Cryptographic device authentication |

### Features

- **Real-time Chat** - WebSocket-connected chat with streaming
- **Configuration** - Edit config through the browser
- **Session Management** - List, switch, reset sessions
- **Agent Management** - Configure and monitor agents
- **Node Management** - View connected devices
- **Tool Display** - View tool execution results

### Security

- HTML sanitized with DOMPurify before rendering
- Ed25519 cryptographic authentication for device pairing
- Served by gateway with auth token validation

---

## Auto-Reply System

**Directory**: `src/auto-reply/`

The auto-reply system handles message processing and response formatting:

### Key Files

| File | Purpose |
|------|---------|
| `reply.ts` | Main reply handler |
| `model.ts` | `/model` command parsing for inline model switching |
| `chunk.ts` | Message chunking for long responses |
| `commands-registry.ts` | Command registry |
| `status.ts` | Status reporting |
| `envelope.ts` | Message envelope structure |
| `heartbeat.ts` | Connection heartbeat |
| `thinking.ts` | LLM reasoning/thinking integration |
| `tokens.ts` | Token counting and management |
| `skill-commands.ts` | Skill command execution |
| `send-policy.ts` | Message sending policies |

### Capabilities

- **Inline Model Switching** - `/model claude-3-5-sonnet` in chat
- **Thinking Elevation** - Enable/disable reasoning modes
- **Message Chunking** - Split long responses for platform limits
- **Block Streaming** - Stream response blocks progressively
- **Directive Processing** - Parse and apply message directives
- **Tool Summarization** - Summarize tool call results

---

## Markdown Processing

**Directory**: `src/markdown/`

### Key Files

| File | Purpose |
|------|---------|
| `ir.ts` | Internal representation (AST) |
| `render.ts` | HTML/text rendering |
| `tables.ts` | Table processing |
| `fences.ts` | Code fence handling |
| `frontmatter.ts` | YAML frontmatter parsing |
| `code-spans.ts` | Inline code handling |
| `whatsapp.ts` | WhatsApp-specific markdown |

Platform-specific rendering adapts markdown for each channel's formatting capabilities (e.g., WhatsApp uses `*bold*` while Discord uses `**bold**`).
