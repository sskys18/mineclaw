# Agent System

## Overview

The Agent system handles **multi-agent orchestration**, model selection, skill loading, tool execution, and auth profile management. It is the core execution engine of OpenClaw.

**Directory**: `src/agents/`
**Files**: 323

---

## Architecture

```
+-------------------+
|  Agent Command    |
|  (CLI / Gateway)  |
+--------+----------+
         |
+--------v----------+
|   Agent Scope      |
|   - Resolve agent  |
|   - Load config    |
|   - Setup workspace|
+--------+-----------+
         |
+--------v-----------+
|  Model Selection    |
|  - Primary model    |
|  - Fallback chain   |
|  - Auth profiles    |
+--------+------------+
         |
+--------v-----------+
|  Agent Runner       |
|  - Pi embedded      |
|  - Claude CLI       |
|  - Custom backends  |
+--------+------------+
         |
+--------v-----------+
|  Tool Execution     |
|  - Bash tools       |
|  - Browser tools    |
|  - Channel tools    |
|  - Memory tools     |
|  - Plugin tools     |
+---------------------+
```

---

## Agent Configuration

Agents are defined in `~/.openclaw/config.json`:

```json
{
  "agents": {
    "list": [
      {
        "id": "main",
        "name": "Primary Agent",
        "model": {
          "provider": "anthropic",
          "model": "claude-3-5-sonnet"
        },
        "skills": {
          "include": ["*"],
          "exclude": []
        },
        "tools": {
          "allow": ["bash", "browser", "memory"],
          "deny": []
        },
        "identity": {
          "name": "OpenClaw",
          "avatar": "..."
        },
        "groupChat": { },
        "sandbox": { }
      }
    ]
  }
}
```

---

## Key Files

| File | Purpose |
|------|---------|
| `agent-scope.ts` | Agent resolution, listing, workspace setup |
| `cli-runner.ts` | Run agent from CLI |
| `pi-embedded.ts` | Embedded Pi agent runner (local LLM) |
| `model-selection.ts` | Model resolution with fallback chain |
| `auth-profiles.ts` | Auth profile management and rotation |
| `skills.ts` | Skills loading and snapshot |
| `tool-policy.ts` | Tool execution policies (allow/deny) |
| `workspace.ts` | Agent workspace setup |
| `bash-tools.ts` | Shell command execution tools |
| `bash-tools.exec.ts` | Bash execution with PTY support |
| `bash-process-registry.ts` | Background process tracking |
| `channel-tools.ts` | Channel interaction tools |
| `bootstrap-files.ts` | Bootstrap file injection |
| `bootstrap-hooks.ts` | Pre-execution hooks |
| `cache-trace.ts` | Cache tracing and debugging |

---

## Agent Types

### 1. Default Agent
Configured via CLI/config. Uses cloud LLM providers.

### 2. Embedded Pi Agent
**File**: `pi-embedded.ts`

Uses `@mariozechner/pi-ai` for local LLM execution:
- Streaming token generation
- Tool calling support
- Extended thinking built-in
- Falls back to cloud if unavailable

### 3. Subagents
Spawned for specific tasks during agent execution. Each gets its own session and tool set.

---

## Model Selection

**File**: `model-selection.ts`

```
1. Check session-level model override
2. Use agent config primary model
3. If primary fails, try fallback models in order
4. Apply auth profile credentials for selected provider
```

### Auth Profile Rotation

**File**: `auth-profiles.ts`

Multiple API keys can be configured per provider. The system:
- Rotates through available keys
- Tracks failures per profile
- Implements cooldown after errors
- Supports priority ordering

---

## Tool Execution

### Bash Tools
**Files**: `bash-tools.ts`, `bash-tools.exec.ts`

- Execute shell commands with PTY support
- Background process management
- Approval-gated execution for dangerous commands
- Path environment management

### Browser Tools
Delegate to `src/browser/` Playwright automation.

### Channel Tools
**File**: `channel-tools.ts`

Tools for interacting with messaging channels:
- Send messages to specific channels/peers
- Read channel status
- Manage channel configuration

### Memory Tools
Search and retrieve from vector memory store.

---

## Tool Policy

**File**: `tool-policy.ts`

Controls which tools an agent can use:

```json
{
  "tools": {
    "allow": ["bash", "browser", "memory-search"],
    "deny": ["file-delete", "network-scan"]
  }
}
```

---

## Bootstrap Files

**File**: `bootstrap-files.ts`

Before agent execution, workspace files are injected:
- `BOOT.md` - Startup instructions
- `AGENTS.md` - Agent-specific instructions
- `CLAUDE.md` - Model-specific instructions
- Workspace context files

---

## Skills System

**File**: `skills.ts`

Skills are loaded as tool packages:
1. Discover skills in `skills/` directory
2. Filter by agent's `skills.include`/`skills.exclude`
3. Create skill snapshot for agent session
4. Register skill tools with agent
