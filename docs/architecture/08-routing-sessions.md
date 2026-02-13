# Routing & Sessions

## Overview

The routing system maps incoming messages to the correct agent and session. Session keys are deterministic and hierarchical, enabling multi-level scoping.

**Directory**: `src/routing/`, `src/sessions/`

---

## Routing

### Key Files

| File | Purpose |
|------|---------|
| `resolve-route.ts` | Route resolution algorithm |
| `session-key.ts` | Session key construction |
| `bindings.ts` | Binding enumeration |

### Route Resolution

When a message arrives from a channel, the router determines which agent handles it:

```
1. Check peer-specific binding (exact DM match)
2. Check thread parent binding
3. Check guild + roles binding (Discord-specific)
4. Check guild/team binding
5. Check account-scoped binding
6. Check channel-level binding
7. Fall back to default agent
```

### Binding Types

| Type | Match Criteria | Example |
|------|---------------|---------|
| `binding.peer` | Direct message peer | WhatsApp number, Discord user ID |
| `binding.peer.parent` | Thread parent | Slack thread TS |
| `binding.guild+roles` | Discord guild + member roles | Guild ID + "admin" role |
| `binding.guild` | Discord guild / Slack workspace | Guild ID |
| `binding.team` | Team-level match | Teams team ID |
| `binding.account` | Account-scoped | Telegram bot account |
| `binding.channel` | Fallback channel match | "telegram", "discord" |
| `default` | Default agent | Always matches |

### Configuration

```json
{
  "routing": {
    "bindings": [
      {
        "agentId": "support",
        "channel": "discord",
        "guild": "123456789",
        "roles": ["support-team"]
      },
      {
        "agentId": "personal",
        "channel": "telegram",
        "peer": "+1234567890"
      },
      {
        "agentId": "main",
        "channel": "*"
      }
    ]
  }
}
```

---

## Session Keys

### Format

```
agent:{agentId}:{accountId}:{chatType}:{peerId}
```

### Examples

| Key | Meaning |
|-----|---------|
| `agent:main:main` | Default session for main agent |
| `agent:main:default:direct:+1234567890` | DM with specific WhatsApp number |
| `agent:design:support:group:slack-C123` | Slack group bound to design agent |
| `agent:main:acp:uuid-here` | IDE session via ACP |

### Properties

- **Deterministic** - Same inputs always produce the same key
- **Human-readable** - Easy to debug
- **Hierarchical** - Scoped by agent, account, chat type, peer

---

## Sessions

### Key Files

| File | Purpose |
|------|---------|
| `model-overrides.ts` | Per-session model selection |
| `level-overrides.ts` | Per-session logging level |
| `send-policy.ts` | Reply/delivery mode (direct, thread, etc.) |
| `input-provenance.ts` | Source tracking (which channel/client) |

### Session State

Each session maintains:

```typescript
{
  key: string;              // Session key
  agentId: string;          // Bound agent
  accountId: string;        // Account context
  transcript: ChatMessage[];// Conversation history
  metadata: {
    modelOverride?: string; // Per-session model
    levelOverride?: string; // Per-session log level
    sendPolicy?: string;    // Delivery mode
    provenance?: string;    // Input source
  };
}
```

### Persistence

Sessions are stored in:
```
~/.openclaw/state/sessions.jsonl
```

Format: JSONL (one JSON object per line, append-only)

### Session Lifecycle

```
Create (first message) -> Active (messages exchanged) -> Compact (periodic) -> Reset (/new command)
```

### Send Policy

Controls how responses are delivered:

| Policy | Behavior |
|--------|----------|
| `direct` | Reply directly to sender |
| `thread` | Reply in thread (Slack, Discord) |
| `broadcast` | Send to channel |
| `silent` | Process but don't respond |
