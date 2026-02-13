# OpenClaw Architecture Overview

## What is OpenClaw?

OpenClaw is a **self-hosted, multi-channel AI assistant gateway**. It connects messaging platforms (WhatsApp, Telegram, Discord, Slack, Signal, iMessage, Teams, Matrix, and more) with AI agents powered by multiple LLM providers (Anthropic Claude, OpenAI, Google Gemini, AWS Bedrock, Ollama).

- **Version**: 2026.2.13
- **License**: MIT
- **Runtime**: Node.js 22.12.0+
- **Language**: TypeScript (core), Swift (macOS/iOS), Kotlin (Android)
- **Monorepo**: pnpm workspace

---

## High-Level Architecture

```
                          +-----------------------+
                          |    External Clients    |
                          |  (Mobile, IDE, Web)    |
                          +----------+------------+
                                     |
                          WebSocket / HTTP / ACP
                                     |
                          +----------v------------+
                          |       Gateway          |
                          |  (Central Hub Server)  |
                          |                        |
                          |  - WebSocket Server    |
                          |  - HTTP REST API       |
                          |  - Session Manager     |
                          |  - Auth & Pairing      |
                          |  - Plugin Host         |
                          |  - Cron Scheduler      |
                          |  - Discovery (mDNS)    |
                          +--+------+----------+--+
                             |      |          |
              +--------------+      |          +---------------+
              |                     |                          |
     +--------v--------+  +--------v--------+   +-------------v--------+
     |   Agent System   |  | Channel Manager |   |    Plugin System      |
     |                  |  |                 |   |                       |
     | - Multi-agent    |  | - Discord       |   | - Discovery & Loading |
     | - Model select   |  | - Telegram      |   | - SDK (openclaw/      |
     | - Tool execution |  | - Slack         |   |   plugin-sdk)         |
     | - Skills         |  | - WhatsApp      |   | - HTTP Handlers       |
     | - Auth profiles  |  | - Signal        |   | - Channel Plugins     |
     | - Subagents      |  | - iMessage      |   | - Tool Plugins        |
     +--------+---------+  | - LINE          |   | - Memory Plugins      |
              |             | - 20+ more...   |   +-----------------------+
              |             +-----------------+
     +--------v---------+
     |   LLM Providers   |
     |                   |
     | - Anthropic       |
     | - OpenAI          |
     | - Google Gemini   |
     | - AWS Bedrock     |
     | - GitHub Copilot  |
     | - Ollama (local)  |
     | - Custom/Plugin   |
     +-------------------+
```

---

## Component Map

| Layer | Components | Location |
|-------|-----------|----------|
| **Entry & CLI** | Bootstrap, CLI parser, command routing | `src/entry.ts`, `src/cli/`, `src/commands/` |
| **Gateway** | WS server, HTTP API, session management, auth | `src/gateway/` (134 files) |
| **ACP Bridge** | IDE integration (Zed, VS Code) via Agent Client Protocol | `src/acp/` |
| **Agents** | Multi-agent orchestration, model selection, tool execution | `src/agents/` (323 files) |
| **Channels** | Unified messaging abstraction | `src/channels/`, `src/discord/`, `src/slack/`, etc. |
| **Extensions** | 37 plugin packages (channels, auth, memory, voice) | `extensions/` |
| **Providers** | LLM API abstraction | `src/providers/` |
| **Plugins** | Plugin discovery, loading, SDK | `src/plugins/`, `src/plugin-sdk/` |
| **Config** | JSON5 config, Zod validation, session store | `src/config/` (133 files) |
| **Routing** | Message-to-agent routing, session keys | `src/routing/` |
| **Memory** | Vector search, embeddings, hybrid retrieval | `src/memory/` |
| **Media** | Media processing, vision, audio transcription | `src/media/`, `src/media-understanding/` |
| **Browser** | Playwright-based web automation | `src/browser/` |
| **Hooks** | Event-driven extensibility | `src/hooks/` |
| **Cron** | Scheduled task execution | `src/cron/` |
| **TTS** | Text-to-speech synthesis | `src/tts/` |
| **UI** | Web control panel (Lit + Vite) | `ui/` |
| **TUI** | Interactive terminal interface | `src/tui/` |
| **Apps** | iOS (Swift), Android (Kotlin), macOS (Swift) | `apps/` |
| **Swabble** | Swift framework for native integration | `Swabble/` |
| **Skills** | 53+ installable tool integrations | `skills/` |
| **Security** | Audit, encryption, content filtering | `src/security/` |
| **Daemon** | Background service (launchd/systemd/schtasks) | `src/daemon/` |
| **Infra** | Env, ports, binaries, TLS, device identity | `src/infra/` |
| **Logging** | Structured logging with redaction | `src/logging/` |

---

## Core Data Flow

### Inbound Message (Channel -> Agent)

```
1. Channel receives message (e.g., Telegram webhook)
2. Channel plugin parses and normalizes message
3. Routing resolves agent + session key from peer/guild bindings
4. Message handler deduplicates and enqueues
5. Agent loads session transcript and config
6. Agent selects LLM model (with fallback)
7. LLM provider streams response with tool calls
8. Response delivered back through channel plugin
```

### Outbound Flow (CLI/IDE -> Agent)

```
1. CLI or IDE sends RPC via WebSocket (chat.send)
2. Gateway authenticates and routes to session
3. Agent executes with streaming events
4. Events streamed back: START -> MESSAGE_CHUNK* -> TOOL_CALL* -> COMPLETE
5. Client renders response in real-time
```

### Gateway RPC Protocol

```
Client -> Gateway:  RequestFrame  { seq, method, params }
Gateway -> Client:  ResponseFrame { seq, result/error }
Gateway -> Client:  EventFrame    { seq, event, data }
```

Key methods: `chat.send`, `chat.abort`, `agent`, `sessions.list`, `config.*`, `cron.*`, `skills.*`, `channels.status`, `device.pair.*`

---

## Design Principles

1. **Gateway as Central Hub** - Single source of truth for sessions, auth, channels. All clients (CLI, mobile, web, IDE) connect to the same gateway.

2. **Plugin-First Extensibility** - Channels, tools, memory backends, and auth providers are all plugins. The `openclaw/plugin-sdk` provides `api.registerChannel()`, `api.registerTool()`, `api.registerHttpHandler()`.

3. **Local-First** - Runs entirely on your own hardware. No cloud dependency required (Ollama for local LLMs). Optional remote gateway for multi-device.

4. **Multi-Model Fallback** - Primary model + fallback chain. Per-session model overrides. Provider-agnostic abstraction.

5. **Session Key Scoping** - Deterministic, hierarchical keys: `agent:{agentId}:{accountId}:{chatType}:{peerId}`. Same key = same transcript.

6. **Lazy Loading** - Commands and modules loaded on demand for fast startup.

7. **Event-Driven Hooks** - `gateway:startup`, `command:new`, `agent:bootstrap` events trigger custom handlers.

---

## Technology Stack

| Category | Technology |
|----------|-----------|
| Runtime | Node.js 22.12+ |
| Language | TypeScript 5.x |
| Bundler | tsdown (Rolldown) |
| Package Manager | pnpm (monorepo) |
| Web UI | Lit 3.x + Vite 7.x |
| Testing | Vitest (unit, e2e, live) |
| CLI Framework | Commander.js |
| Config Validation | Zod |
| Config Format | JSON5 |
| WebSocket | ws |
| HTTP | Express |
| Browser Automation | Playwright |
| Vector DB | SQLite + sqlite-vec |
| iOS/macOS | Swift + SwiftUI |
| Android | Kotlin + Jetpack Compose |
| Containerization | Docker |
| Deployment | Fly.io, Render, Docker Compose |
| Documentation | Mintlify (i18n: en, zh-CN, ja-JP) |

---

## File Count by Module

| Module | Files | Description |
|--------|-------|-------------|
| `src/agents/` | 323 | Agent execution engine |
| `src/commands/` | 190 | CLI command implementations |
| `src/infra/` | 156 | Infrastructure utilities |
| `src/gateway/` | 134 | Gateway server |
| `src/config/` | 133 | Configuration system |
| `src/cli/` | 113 | CLI interface |
| `src/telegram/` | 88 | Telegram channel |
| `src/discord/` | 44 | Discord channel |
| `src/plugins/` | 46 | Plugin system |
| `src/slack/` | 36 | Slack channel |
| `src/line/` | 36 | LINE channel |
| `skills/` | 53 dirs | Tool integrations |
| `extensions/` | 37 dirs | Plugin extensions |

---

## Document Index

| Doc | Description |
|-----|-------------|
| [01-bootstrap-cli.md](./01-bootstrap-cli.md) | Entry point, CLI system, command routing |
| [02-gateway.md](./02-gateway.md) | Gateway server, WebSocket, HTTP API |
| [03-acp-bridge.md](./03-acp-bridge.md) | Agent Client Protocol for IDE integration |
| [04-agents.md](./04-agents.md) | Multi-agent system, model selection, tools |
| [05-providers.md](./05-providers.md) | LLM provider abstraction |
| [06-plugins.md](./06-plugins.md) | Plugin discovery, loading, SDK |
| [07-config.md](./07-config.md) | Configuration system |
| [08-routing-sessions.md](./08-routing-sessions.md) | Message routing and session management |
| [09-channels.md](./09-channels.md) | Channel abstraction layer |
| [10-extensions.md](./10-extensions.md) | All 37 extensions detailed |
| [11-memory.md](./11-memory.md) | Vector memory and hybrid search |
| [12-media.md](./12-media.md) | Media handling and understanding |
| [13-browser.md](./13-browser.md) | Browser automation (Playwright) |
| [14-hooks-cron.md](./14-hooks-cron.md) | Hooks system and scheduled tasks |
| [15-tui-web-ui.md](./15-tui-web-ui.md) | Terminal UI and Web control panel |
| [16-apps-platforms.md](./16-apps-platforms.md) | iOS, Android, macOS apps |
| [17-skills.md](./17-skills.md) | Skills system (53+ integrations) |
| [18-security.md](./18-security.md) | Security, audit, and encryption |
| [19-deployment.md](./19-deployment.md) | Docker, daemon, cloud deployment |
