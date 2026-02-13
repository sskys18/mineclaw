# Hooks & Cron System

## Hooks System

### Overview

The hooks system provides **event-driven extensibility**. Hooks listen for system events and execute custom logic. They can be bundled (shipped with OpenClaw), managed (user-installed), or workspace-specific.

**Directory**: `src/hooks/`

### Architecture

```
+------------------+
|  Hook Loader     |
|  (loader.ts)     |
|  Discovers hooks:|
|  - Bundled       |
|  - Managed       |
|  - Workspace     |
+--------+---------+
         |
+--------v---------+
|  Hook Registry   |
|  (hooks.ts)      |
|  Dispatches      |
|  events to       |
|  handlers        |
+--------+---------+
         |
+--------v---------+
|  Hook Handlers   |
|  (handler.ts)    |
|  Custom logic    |
+------------------+
```

### Key Files

| File | Purpose |
|------|---------|
| `hooks.ts` | Hook registry and dispatcher |
| `loader.ts` | Hook loader (bundled and custom) |
| `install.ts` | Hook installation |
| `frontmatter.ts` | YAML frontmatter parsing |
| `bundled-dir.ts` | Bundled hooks discovery |
| `internal-hooks.ts` | Internal hook definitions |
| `workspace.ts` | Workspace hook management |
| `gmail.ts` | Gmail integration hooks |
| `gmail-watcher.ts` | Gmail watch service |

### Event Types

| Event | Trigger |
|-------|---------|
| `command` | Any CLI command executed |
| `command:new` | `/new` command (new session) |
| `command:reset` | `/reset` command |
| `command:stop` | `/stop` command |
| `agent:bootstrap` | Before workspace bootstrap files are injected |
| `gateway:startup` | Gateway starts (after channels start) |

### Bundled Hooks

| Hook | Event | Purpose |
|------|-------|---------|
| `session-memory` | `command:new` | Auto-save session context to memory |
| `command-logger` | `command` | Audit all command events to JSONL log |
| `boot-md` | `gateway:startup` | Execute BOOT.md instructions at startup |

### Hook Structure

```
my-hook/
├── HOOK.md          # Metadata in YAML frontmatter + docs
└── handler.ts       # Handler implementation (default export)
```

### HOOK.md Format

```yaml
---
name: my-hook
description: "Short description"
metadata:
  openclaw:
    emoji: "🔗"
    events: ["command:new", "session:start"]
    requires:
      bins: ["node"]
      env: ["API_KEY"]
      os: ["darwin", "linux"]
    install:
      - id: bundled
        kind: bundled
---
# Hook Title
Documentation goes here...
```

### Handler API

```typescript
interface InternalHookEvent {
  type: "command" | "session" | "agent" | "gateway";
  action: string;       // e.g., 'new', 'reset', 'stop'
  sessionKey: string;
  context: Record<string, unknown>;
  timestamp: Date;
  messages: string[];    // Push messages here to send to user
}

const myHandler: HookHandler = async (event) => {
  if (event.type === "command" && event.action === "new") {
    event.messages.push("Session saved to memory!");
  }
};
export default myHandler;
```

### Hook Discovery Locations

| Location | Priority | Scope |
|----------|----------|-------|
| `<workspace>/hooks/` | Highest | Workspace-only |
| `~/.openclaw/hooks/` | Medium | All workspaces |
| Built-in `hooks/bundled/` | Lowest | Always available |

### Management Commands

```bash
openclaw hooks list              # List all hooks
openclaw hooks info session-memory  # Show hook details
openclaw hooks enable session-memory  # Enable a hook
openclaw hooks disable command-logger # Disable a hook
openclaw hooks check              # Check hook status
```

---

## Cron System

### Overview

The cron system enables **scheduled task execution** with isolated agent runners, job delivery, and execution logging.

**Directory**: `src/cron/`

### Key Files

| File | Purpose |
|------|---------|
| `service.ts` | Cron service lifecycle |
| `schedule.ts` | Schedule parsing and execution |
| `delivery.ts` | Task delivery mechanism |
| `isolated-agent.ts` | Isolated agent runner per job |
| `run-log.ts` | Execution logging |
| `store.ts` | Schedule storage (SQLite) |
| `normalize.ts` | Schedule normalization |
| `session-reaper.ts` | Expired session cleanup |

### Architecture

```
+-------------------+
|  Cron Service     |
|  (service.ts)     |
+--------+----------+
         |
+--------v----------+
|  Schedule Parser  |
|  (schedule.ts)    |
|  Parse cron expr  |
+--------+----------+
         |
+--------v----------+
|  Isolated Agent   |
|  Runner           |
|  (isolated-agent) |
+--------+----------+
         |
+--------v----------+
|  Delivery         |
|  (delivery.ts)    |
|  Send result to   |
|  channel/session  |
+-------------------+
```

### Capabilities

- **Cron Expressions** - Standard cron syntax (`0 9 * * MON-FRI`)
- **Isolated Execution** - Each job runs in its own agent session
- **Delivery Planning** - Results delivered to configured channels
- **Execution Logging** - JSONL audit trail of all runs
- **Session Cleanup** - Automatic reaping of expired cron sessions

### Gateway RPC Methods

```
cron.list     - List all scheduled jobs
cron.add      - Add a new cron job
cron.update   - Update existing job
cron.run      - Manually trigger a job
cron.delete   - Remove a job
```

### Example Cron Job

```json
{
  "id": "morning-briefing",
  "schedule": "0 9 * * MON-FRI",
  "agentId": "main",
  "prompt": "Give me a morning briefing of today's schedule and news",
  "delivery": {
    "channel": "telegram",
    "peer": "+1234567890"
  }
}
```
