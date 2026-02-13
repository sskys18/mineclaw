# Channel Abstraction Layer

## Overview

Channels provide a unified interface for messaging platforms. Each channel implements adapter interfaces for messaging, authentication, threading, commands, security, and streaming.

**Directory**: `src/channels/`

---

## Architecture

```
+-------------------+
|  Channel Registry  |
|  (registry.ts)     |
+--------+----------+
         |
+--------v----------+
| Channel Plugin     |
| Adapters:          |
|  - Messaging       |
|  - Auth            |
|  - Threading       |
|  - Commands        |
|  - Security        |
|  - Streaming       |
|  - Group           |
+--------------------+
```

---

## Channel Plugin Interfaces

### Core Interface

```typescript
type ChannelPlugin = {
  id: string;
  name: string;
  adapters: {
    messaging: ChannelMessagingAdapter;
    auth?: ChannelAuthAdapter;
    threading?: ChannelThreadingAdapter;
    commands?: ChannelCommandAdapter;
    security?: ChannelSecurityAdapter;
    streaming?: ChannelStreamingAdapter;
    group?: ChannelGroupAdapter;
  };
};
```

### ChannelMessagingAdapter

Send and receive messages:

```typescript
type ChannelMessagingAdapter = {
  receive: (context) => Promise<InboundMessage[]>;
  send: (target, message) => Promise<void>;
};
```

### ChannelAuthAdapter

Authentication flows:

```typescript
type ChannelAuthAdapter = {
  login: (credentials) => Promise<void>;
  logout: () => Promise<void>;
  isAuthenticated: () => boolean;
};
```

### ChannelThreadingAdapter

Thread-based conversations:

```typescript
type ChannelThreadingAdapter = {
  replyInThread: (threadId, message) => Promise<void>;
  getThreadMessages: (threadId) => Promise<Message[]>;
};
```

### ChannelCommandAdapter

Slash commands:

```typescript
type ChannelCommandAdapter = {
  registerCommands: (commands) => Promise<void>;
  handleCommand: (command, args) => Promise<void>;
};
```

### ChannelSecurityAdapter

DM/group allowlists:

```typescript
type ChannelSecurityAdapter = {
  isDmAllowed: (sender) => boolean;
  isGroupAllowed: (group) => boolean;
};
```

### ChannelStreamingAdapter

Character-by-character streaming:

```typescript
type ChannelStreamingAdapter = {
  startStream: (target) => StreamHandle;
  appendChunk: (handle, text) => void;
  finishStream: (handle) => Promise<void>;
};
```

---

## Built-in Channels

| Channel | Directory | Files | Key Features |
|---------|-----------|-------|--------------|
| **Discord** | `src/discord/` | 44 | Slash commands, threads, reactions, guilds, roles |
| **Telegram** | `src/telegram/` | 88 | Bot API, inline keyboards, media groups, polls |
| **Slack** | `src/slack/` | 36 | Socket Mode, threads, blocks, app mentions |
| **WhatsApp** | `src/web/` | 20+ | Baileys library, QR login, media, groups |
| **Signal** | `src/signal/` | 24 | Signal CLI bridge, disappearing messages |
| **iMessage** | `src/imessage/` | 16 | Native macOS integration, Tapback reactions |
| **LINE** | `src/line/` | 36 | Messaging API, rich menus, Flex messages |

---

## Key Files

| File | Purpose |
|------|---------|
| `registry.ts` | Channel plugin registry and lifecycle |
| `dock.ts` | Lightweight channel metadata (for UI listing) |
| `allowlists/` | DM/group allow/block list management |
| `command-gating.ts` | Command access control per channel |
| `mention-gating.ts` | Mention-based activation gating |
| `typing.ts` | Typing indicator handling |
| `plugins/types.ts` | Plugin interface definitions |

---

## Channel Lifecycle

```
1. Plugin registered (via extension or built-in)
2. Authentication (login with token/QR/OAuth)
3. Monitor (start listening for messages)
4. Message received -> Routing -> Agent
5. Response -> Channel plugin -> Platform
6. Logout/disconnect (cleanup)
```

---

## Allowlists

Control who can interact with the assistant:

```json
{
  "channels": {
    "telegram": {
      "allowlist": {
        "dms": ["+1234567890", "@username"],
        "groups": ["group-id-1"]
      }
    }
  }
}
```
