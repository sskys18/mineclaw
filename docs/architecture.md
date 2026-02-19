# Mineclaw Architecture

## System Overview

Mineclaw is a personal AI assistant deployed on a home server, accessed via Telegram and a web panel. It follows OpenClaw's architecture patterns compressed into ~102 source files.

```
                    Telegram Bot API
                         |
                   +-----------+
                   |  grammY   |
                   |  Adapter  |
                   +-----------+
                         |
+--------+        +-----------+        +----------+
| Web    | <----> |  Gateway  | <----> | Agent    |
| Panel  |  WS    |  Server   |  AI SDK| Runner   |
| (Lit)  |        +-----------+        +----------+
+--------+             |                    |
                  +-----------+        +----------+
                  |   Config  |        | Provider |
                  |   System  |        | Registry |
                  +-----------+        +----------+
                       |                    |
                  +-----------+        +----------+
                  |  Session  |        |  Memory  |
                  |  Manager  |        |  System  |
                  +-----------+        +----------+
```

## Components

### Gateway Server (`src/gateway/`)
HTTP + WebSocket server. The central hub.

- **HTTP API**: `/api/health`, `/api/status`, `/api/config`
- **WebSocket RPC**: Method dispatch via `RequestFrame`/`ResponseFrame`
- **Event streaming**: `EventFrame` for real-time updates
- **OpenAI-compatible API**: `/v1/chat/completions`, `/v1/models`
- **Config hot-reload**: File watcher with validation

### Agent System (`src/agents/`)
Multi-agent execution using Vercel AI SDK.

- **Runner**: `streamText()` execution with event streaming
- **Agent Scope**: Resolution from config by ID
- **Model Selection**: Primary + fallback chain
- **Tool Registry**: Global tool registry with per-agent allow/deny
- **Bootstrap**: BOOT.md + AGENTS.md system prompt injection
- **Subagent**: Non-streaming `generateText()` for cron/tools

### Providers (`src/providers/`)
AI model provider management.

- **Registry**: Auto-registers from config + env vars
- **Create Model**: Factory resolving `provider:model` strings to AI SDK `LanguageModel`
- Supports: Anthropic, OpenAI, Google, Ollama, DeepSeek, Groq, OpenRouter, Together, Fireworks, Moonshot, and any OpenAI-compatible endpoint

### Routing (`src/routing/`)
Maps inbound messages to agents and sessions.

- **Session Key**: `agent:{agentId}:{channel}:{peerKind}:{peerId}`
- **Route Resolution**: Hierarchical binding matching (peer -> channel -> default)
- **DM Scope**: Configurable session isolation (main, per-peer, per-channel-peer)

### Sessions (`src/sessions/`)
Conversation persistence.

- **JSONL Store**: Append-only file, crash-safe
- **Session Manager**: In-memory cache with LRU trimming
- **Max History**: Configurable limit per session

### Channels (`src/channels/`)
Channel abstraction layer.

- **ChannelPlugin Interface**: `start()`, `stop()`, `sendMessage()`, `isRunning()`
- **Message Handler**: Inbound -> routing -> agent -> outbound pipeline
- **Telegram Adapter**: grammY-based with streaming via `editMessageText`

### Memory System (`src/memory/`)
Long-term memory with ~2200 LOC.

- **SQLite + sqlite-vec**: Vector storage and BM25 full-text search
- **Semantic Chunking**: Paragraph/section splitting with 12% overlap
- **Contextual Retrieval**: Document summary prepended before embedding
- **Hybrid Search**: Vector + BM25 + Reciprocal Rank Fusion
- **Reranking**: Gemini Flash post-search relevance reranking
- **Exponential Decay**: Half-life 30 days, multiplied into search scores
- **Session Auto-indexing**: Completed sessions indexed automatically
- **Compression**: 14-day sessions summarized via Claude Haiku, originals deleted

### Auth (`src/auth/`)
Device identity and pairing.

- **Ed25519 Keys**: Generated on first run, SHA-256 fingerprint
- **Pairing Flow**: Request -> approve -> exchange (5-min expiry)
- **Roles**: Operator (full access) and Node (chat only)
- **Rate Limiter**: Per-IP sliding window (60 HTTP/min, 30 WS/min, 5 auth fail -> 15min ban)

### Tools (`src/tools/`)
Agent-callable tools.

| Tool | Description |
|------|-------------|
| `bash` | Shell command execution |
| `browser` | Playwright headless browser |
| `web_fetch` | URL fetch with Readability extraction |
| `memory_search` | Long-term memory search |
| `channel_send` | Send message through a channel |

### Skills (`src/skills/`)
SKILL.md-based capability extensions.

- **Discovery**: Scans `built-in/`, `~/.mineclaw/skills/`, and `./skills/`
- **Format**: SKILL.md with name, description, triggers, and system prompt addition
- **Built-in**: Weather (wttr.in), GitHub (gh CLI)

### Hooks (`src/hooks/`)
Event-driven extensibility.

- **Events**: boot, session.start/end/reset, message.sent/received, agent.start/complete, config.changed
- **Built-in**: session-memory (auto-index), boot-md (BOOT.md loading)

### Cron (`src/cron/`)
Scheduled job execution.

- **Scheduler**: cron-parser based scheduling
- **Executor**: Isolated subagent runs
- **Store**: SQLite run log persistence
- **Delivery**: Optional channel + peer for output delivery

## RPC Protocol Reference

### Frame Types

```typescript
RequestFrame:  { type: 'req', id: string, method: string, params?: unknown }
ResponseFrame: { type: 'res', id: string, ok: boolean, payload?: unknown, error?: ErrorShape }
EventFrame:    { type: 'event', event: string, payload?: unknown, seq?: number }
```

### Methods

| Method | Description |
|--------|-------------|
| `health` | Health check |
| `status` | System status |
| `chat.send` | Send message, start streaming |
| `chat.abort` | Abort active chat |
| `chat.history` | Get session history |
| `sessions.list` | List all sessions |
| `sessions.preview` | Preview recent messages |
| `sessions.patch` | Update session metadata |
| `sessions.reset` | Clear a session |
| `agent` | Get agent details |
| `agent.list` | List all agents |
| `config.get` | Get config (or path) |
| `config.set` | Set config value |
| `config.reload` | Reload config from disk |
| `models.list` | List available models |
| `skills.list` | List loaded skills |
| `cron.list` | List cron jobs |
| `channels.status` | Channel status |
| `device.pair.request` | Request device pairing |
| `device.pair.approve` | Approve pairing request |
| `device.pair.list` | List paired devices |
| `device.pair.revoke` | Revoke device pairing |
| `logs.tail` | Tail recent logs |

### Events

| Event | Payload |
|-------|---------|
| `chat` | ChatEvent (start/chunk/tool-call/tool-result/complete/error) |
| `config.changed` | { timestamp } |
| `session.updated` | { sessionKey } |
| `cron.fired` | { jobId } |
| `channel.status` | { channelId, status } |

## Config Schema

Config file: `~/.mineclaw/config.json5`

```json5
{
  gateway: { host, port, token, maxPayload, tickIntervalMs, healthcheckPingUrl },
  agents: {
    default: "main",
    list: [{
      id, displayName, model, provider?, systemPrompt?, temperature?,
      maxTokens?, maxSteps?, tools?: { allow?, deny? }, fallbackModels?
    }]
  },
  providers: [{ id, type, baseURL?, profile?: { apiKey?, headers? } }],
  routing: { bindings: [{ agentId, match: { channel, peer? } }] },
  session: { dmScope, maxHistory, identityLinks? },
  telegram: { enabled, token?, allowedUsers?, webhook? },
  memory: { enabled, embeddingProvider, embeddingModel, chunkOverlap, decayHalfLifeDays, reranker? },
  cron: { jobs: [{ id, schedule, agentId?, prompt, channel?, peer?, enabled }] },
  browser: { maxInstances, memoryLimitMb, timeout },
  rateLimit: { httpPerMinute, wsPerMinute, authFailMax, authFailBanMinutes }
}
```

## Data Directory

```
~/.mineclaw/
  config.json5
  state/
    sessions.jsonl
    identity/device.json
  memory/memory.db
  media/
  backups/
  logs/
    app.jsonl
    audit.jsonl
  skills/
  hooks/
  paired-devices.json
```
