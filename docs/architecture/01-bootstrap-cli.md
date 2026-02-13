# Bootstrap & CLI System

## Entry Point

**Files**: `src/entry.ts`, `src/index.ts`, `openclaw.mjs`

### Bootstrap Sequence

```
openclaw.mjs (ESM entry)
  |
  v
src/entry.ts
  |- Suppress experimental Node.js warnings (respawns process if needed)
  |- Load .env files via dotenv
  |- Normalize environment variables
  |- Set process title and error handlers
  |- Initialize logging infrastructure
  |- Ensure binary dependencies available
  |
  v
src/index.ts
  |- Build Commander.js program
  |- Enable console capture
  |- Assert supported Node.js runtime
  |
  v
src/cli/run-main.ts
  |- Lazy-load primary command handler
  |- Register plugin CLI commands
  |- Parse argv and execute
```

### Key Design: Warning Suppression

OpenClaw uses experimental Node.js APIs. To suppress warnings, `entry.ts` checks if the process was spawned with the correct flags. If not, it respawns itself with `--no-warnings` to provide a clean user experience.

---

## CLI System

**Directory**: `src/cli/`
**Files**: 113
**Framework**: Commander.js

### Key Files

| File | Purpose |
|------|---------|
| `program.ts` | Commander.js program builder, registers all subcommands |
| `run-main.ts` | Core CLI routing, bootstrap, and initialization |
| `deps.ts` | Dependency injection container for CLI commands |
| `argv.ts` | Argument parsing utilities |
| `prompt.ts` | Interactive user prompts |
| `channel-auth.ts` | Channel authentication flows |
| `daemon-cli.ts` | Daemon management (launchd/systemd) |
| `profile.ts` | CLI profile application for different workspaces |

### Main Commands

```
openclaw gateway          # Start the Gateway server
openclaw agent            # Run an agent command
openclaw channels         # Manage messaging channels
openclaw config           # Configuration management
openclaw daemon           # Install/control background daemon
openclaw onboard          # Run onboarding wizard
openclaw doctor           # System diagnostics
openclaw update           # Self-update mechanism
openclaw hooks            # Manage hooks
openclaw skills           # Manage skills
openclaw memory           # Memory operations
openclaw cron             # Scheduled task management
```

### Lazy Loading Pattern

Commands are registered but not loaded until invoked, keeping startup fast:

```typescript
// In CLI routing - command is lazy-loaded
await registerSubCliByName(program, primaryCommand);
```

### Dependency Injection

The CLI uses a `deps` object pattern for testability:

```typescript
const deps = createDefaultDeps();
// Contains: config loader, channel manager, message resolver, etc.
// Passed to command handlers
```

---

## Commands System

**Directory**: `src/commands/`
**Files**: 190

### Key Command Modules

| File | Purpose |
|------|---------|
| `agent.ts` | Main agent execution (the workhorse command) |
| `agents.ts` | Multi-agent management and listing |
| `channels.ts` | Channel setup, login, logout, status |
| `auth-choice.*.ts` | Provider authentication selection flows |
| `agent/delivery.ts` | Response delivery to channels |
| `agent/session.ts` | Session management for agent runs |
| `configure.*.ts` | Interactive configuration workflows |

### Agent Command Flow

```typescript
// Simplified agent command flow
async function runAgentCommand(opts: AgentCommandOpts) {
  const config = await loadConfig();
  const agent = resolveAgent(config, opts.agentId);
  const session = await resolveSession(opts.sessionKey);
  const model = await selectModel(agent, session);
  const result = await executeAgent(agent, model, session, opts.message);
  await deliverResult(result, opts.deliveryTarget);
}
```

### AgentCommandOpts

```typescript
type AgentCommandOpts = {
  agentId?: string;
  sessionKey?: string;
  message?: string;
  model?: string;
  deliveryTarget?: DeliveryTarget;
  interactive?: boolean;
  // ... more options
};
```
