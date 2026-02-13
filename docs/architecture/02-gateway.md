# Gateway Server

## Overview

The Gateway is OpenClaw's **central hub** - a combined WebSocket + HTTP server that manages sessions, channels, agents, authentication, plugins, discovery, and cron jobs. All clients (CLI, IDE, mobile apps, web UI) connect to it.

**Directory**: `src/gateway/`
**Files**: 134
**Key File**: `server.impl.ts` (663 LOC) - main bootstrap

---

## Architecture

```
                    +------------------+
                    |   Gateway Server |
                    +------------------+
                    |                  |
          +---------+        +--------+--------+
          |                  |                  |
    WebSocket Server    HTTP Server       Discovery
    (ws clients)        (REST API)        (Bonjour/
                                          Tailscale)
          |                  |
    +-----+-----+     +-----+-----+
    |           |     |           |
  RPC        Events  OpenAI    Control
  Methods    Stream  Compat    UI API
                     API
```

---

## Server Bootstrap

**File**: `src/gateway/server.impl.ts`

```
1. Load configuration
2. Create channel manager
3. Initialize plugin system
4. Start discovery (Bonjour/mDNS)
5. Attach WebSocket handlers
6. Start HTTP server
7. Run boot hooks (gateway:startup)
8. Begin channel monitoring
```

---

## RPC Protocol

### Frame Types

```typescript
// Client -> Gateway
type RequestFrame = {
  seq: number;
  method: string;
  params: Record<string, unknown>;
  idempotencyKey?: string;
};

// Gateway -> Client (response)
type ResponseFrame = {
  seq: number;
  result?: unknown;
  error?: { code: number; message: string };
};

// Gateway -> Client (event)
type EventFrame = {
  seq: number;
  event: string;  // "chat", "agent", "system", etc.
  data: {
    type: string;  // "message_chunk", "complete", "tool_call", etc.
    content?: string;
    metadata?: Record<string, unknown>;
  };
};
```

### Gateway Methods (RPC Interface)

| Category | Methods |
|----------|---------|
| **Agent** | `agent`, `agent.wait`, `agent.identity.*` |
| **Chat** | `chat.send`, `chat.abort`, `chat.history` |
| **Sessions** | `sessions.list`, `sessions.preview`, `sessions.patch`, `sessions.reset` |
| **Channels** | `channels.status`, `channels.logout` |
| **Config** | `config.get`, `config.set`, `config.reload` |
| **Skills** | `skills.status`, `skills.install`, `skills.update` |
| **Cron** | `cron.list`, `cron.add`, `cron.update`, `cron.run` |
| **Models** | `models.list` |
| **Nodes** | `node.invoke`, `node.pair.*` |
| **System** | `health`, `logs.tail`, `status`, `usage.*` |
| **Wizard** | `wizard.*` |
| **Device** | `device.pair.*`, `device.token.*` |

---

## Authentication Model

**File**: `src/gateway/auth.ts`, `src/gateway/device-auth.ts`

### Auth Methods

1. **Token + Password** - Static token for API access
2. **Device Identity** - Self-signed certificate per device
3. **Ed25519 Signing** - Cryptographic device authentication

### Role-Based Access

```typescript
type AuthRole = "operator" | "node";

type AuthScopes = {
  read: boolean;
  write: boolean;
  approvals: boolean;
  pairing: boolean;
  admin: boolean;
};
```

---

## Event Streaming

When an agent processes a message, the gateway streams events:

```
chat START
  |
  v
chat MESSAGE_CHUNK  (repeated, token by token)
  |
  v
agent TOOL_CALL     (if tool invoked)
  |
  v
chat MESSAGE_CHUNK  (more response after tool)
  |
  v
chat COMPLETE
```

---

## HTTP API Endpoints

**File**: `src/gateway/server-http.ts` (555 LOC)

### OpenAI-Compatible API

**File**: `src/gateway/openresponses-http.ts` (945 LOC)

The gateway exposes OpenAI-compatible endpoints:
- `POST /v1/chat/completions` - Chat completions API
- `POST /v1/responses` - OpenResponses API

This allows any OpenAI-compatible client to use OpenClaw as a backend.

### Control UI API

**File**: `src/gateway/control-ui.ts`

Serves the web control panel (built from `ui/`) and provides backend endpoints for configuration, session management, and real-time updates.

---

## Key Components

### Session Management

**File**: `src/gateway/session-utils.ts` (730 LOC)

- Session creation and resolution from keys
- Transcript persistence (JSONL format)
- Session listing with previews
- Session reset and cleanup

### Config Hot-Reload

**File**: `src/gateway/config-reload.ts`

Watches config file for changes and hot-reloads without restart.

### Execution Approval Manager

**File**: `src/gateway/exec-approval-manager.ts`

Manages approval workflows for potentially dangerous tool executions (e.g., shell commands, file modifications).

### Chat Attachments

**File**: `src/gateway/chat-attachments.ts`

Handles media attachments in chat messages - images, audio, documents.

### WebSocket Logging

**File**: `src/gateway/ws-logging.ts`

Structured logging for WebSocket connections, disconnections, and errors.

---

## Discovery

The gateway advertises itself on the local network:
- **Bonjour/mDNS** - For iOS/macOS device discovery
- **Tailscale** - For remote device discovery

---

## Configuration

```json
{
  "gateway": {
    "bind": "127.0.0.1",
    "port": 4080,
    "auth": {
      "token": "...",
      "password": "..."
    },
    "tls": {
      "enabled": false,
      "cert": "...",
      "key": "..."
    }
  }
}
```
