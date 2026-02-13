# Configuration System

## Overview

OpenClaw uses a JSON5 configuration file validated with Zod schemas. Configuration supports runtime overrides, hot-reload, session-level overrides, and migration from legacy formats.

**Directory**: `src/config/` (133 files)

---

## Config File Location

```
~/.openclaw/config.json     (or openclaw.json)
```

Format: JSON5 (supports comments, trailing commas)

---

## Configuration Sections

```json
{
  // Gateway server settings
  "gateway": {
    "bind": "127.0.0.1",
    "port": 4080,
    "auth": { "token": "...", "password": "..." },
    "tls": { "enabled": false }
  },

  // Multi-agent configuration
  "agents": {
    "list": [
      {
        "id": "main",
        "model": { "provider": "anthropic", "model": "claude-3-5-sonnet" },
        "skills": { "include": ["*"] },
        "tools": { "allow": ["*"] },
        "identity": { "name": "OpenClaw" }
      }
    ]
  },

  // Channel configurations
  "channels": {
    "discord": { "token": "..." },
    "telegram": { "token": "..." },
    "slack": { "token": "...", "appToken": "..." }
  },

  // Agent-to-channel routing
  "routing": {
    "bindings": [
      {
        "agentId": "main",
        "channel": "telegram",
        "peer": "+1234567890"
      }
    ]
  },

  // Global tool policies
  "tools": {
    "allow": ["*"],
    "deny": []
  },

  // Plugin configuration
  "plugins": {
    "entries": {
      "memory-core": { "enabled": true },
      "discord": { "enabled": true }
    },
    "slots": { "memory": "memory-core" },
    "loadPaths": []
  },

  // Hook configuration
  "hooks": {
    "internal": {
      "enabled": true,
      "entries": {
        "session-memory": { "enabled": true }
      }
    }
  }
}
```

---

## Key Files

| File | Purpose |
|------|---------|
| `config.ts` | Main config loader |
| `io.ts` | File I/O, JSON5 parsing |
| `paths.ts` | Config directory resolution |
| `types.ts` | TypeScript config types |
| `zod-schema.ts` | Zod validation schemas |
| `defaults.ts` | Default values |
| `sessions.ts` | Session store management |
| `commands.ts` | Config command handling |
| `channel-capabilities.ts` | Channel feature detection |
| `agent-limits.ts` | Agent rate limiting |

---

## Config Precedence

```
1. CLI Flags           (highest priority)
2. Environment Variables
3. Session-level Overrides
4. Config File
5. Defaults            (lowest priority)
```

---

## Session Store

**File**: `src/config/sessions.ts`

Sessions are persisted separately:

```
~/.openclaw/state/sessions.jsonl
```

Each session has:
- Session key (deterministic)
- Transcript (chat messages)
- Model overrides
- Metadata

---

## Hot Reload

**File**: `src/gateway/config-reload.ts`

The gateway watches the config file and reloads on change:
- Channel configurations updated
- Routing bindings refreshed
- Plugin states re-evaluated
- No server restart required

---

## Validation

All configuration is validated using Zod schemas at load time. Invalid config produces clear error messages with field paths.
