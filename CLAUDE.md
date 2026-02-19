# Mineclaw

Personal AI assistant following OpenClaw's architecture patterns. Compressed from 1000+ files to ~100 source files.

## Quick Reference

- **Runtime**: Bun (not Node.js)
- **Package manager**: `bun` (not npm/pnpm)
- **Language**: TypeScript (strict mode)
- **Config format**: JSON5 at `~/.mineclaw/config.json5`
- **AI SDK**: Vercel AI SDK (`ai`, `@ai-sdk/*`)
- **Telegram**: grammY
- **Web panel**: Lit 3.x + Vite
- **Database**: SQLite via `bun:sqlite` + sqlite-vec
- **Validation**: Zod schemas
- **Logging**: pino

## Commands

```bash
bun install              # Install dependencies
bun run build            # Build TypeScript (tsc)
bun run dev              # Dev mode with watch
bun run start            # Production start
bun run ui:dev           # Dev web panel
bun run ui:build         # Build web panel
mineclaw login           # OpenAI OAuth login (Codex flow, ChatGPT subscription)
```

## Project Structure

```
src/
  config/     # Zod schema, JSON5 loader, hot-reload
  gateway/    # HTTP + WebSocket server, RPC router, event stream
  agents/     # Vercel AI SDK runner, tool registry, bootstrap
  providers/  # Provider registry, model factory
  routing/    # Session keys, route resolution, bindings
  sessions/   # JSONL persistence, session manager
  channels/   # Channel abstraction, message handler
  telegram/   # grammY adapter, commands, streaming
  memory/     # SQLite + sqlite-vec, hybrid search, reranking, decay
  tools/      # bash, browser, web-fetch, memory-search, channel-send
  skills/     # SKILL.md discovery, built-in skills
  hooks/      # Event dispatcher, HOOK.md discovery
  cron/       # Scheduler, SQLite store, executor
  auth/       # Ed25519 device identity, pairing, rate limiter, OpenAI OAuth
  infra/      # Logger, paths, env helpers, mDNS
  shared/     # Errors, typed events, utils
ui/           # Lit 3.x web panel (separate package)
docs/         # Architecture docs
```

## Key Patterns

- **RPC Protocol**: `RequestFrame`/`ResponseFrame`/`EventFrame` over WebSocket
- **Session Keys**: `agent:{agentId}:{channel}:{peerKind}:{peerId}`
- **Event Stream**: START -> CHUNK -> TOOL-CALL -> TOOL-RESULT -> COMPLETE
- **Route Resolution**: peer -> channel -> default (hierarchical bindings)
- **Memory Search**: Vector + BM25 + Reciprocal Rank Fusion + decay + reranking
- **Config Hot-Reload**: chokidar watcher + Zod validation + broadcast

## Conventions

- Use `.js` extensions in all imports (TypeScript with ESM)
- Use `node:` prefix for Node built-in modules (e.g., `node:path`, `node:fs`) — Bun supports these
- Use `bun:sqlite` for SQLite (not better-sqlite3)
- Use `createSubLogger('name')` for module-level loggers
- Error types extend `AppError` from `shared/errors.ts`
- Config access via `getConfig()` from `config/loader.ts`
- Tools use Vercel AI SDK `tool()` helper with Zod parameter schemas
- Channel plugins implement `ChannelPlugin` interface
- Skills are SKILL.md files with name, description, triggers, system prompt

## Auth Roles

- `operator`: Full access (all RPC methods)
- `node`: Chat-only access (limited RPC methods)

## Environment Variables

Provider keys auto-register providers (no config needed):
- `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`
- `DEEPSEEK_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`
- `TELEGRAM_BOT_TOKEN`, `MINECLAW_TOKEN`, `MINECLAW_PORT`, `MINECLAW_HOST`

`mineclaw login` provides OpenAI auth via Codex OAuth (ChatGPT Plus/Pro subscription → API key).
Stored credentials at `~/.mineclaw/state/auth/openai.json` auto-load when `OPENAI_API_KEY` is unset.

## Data Directory

`~/.mineclaw/` — config, sessions (JSONL), memory (SQLite), device identity, logs, backups.

## Architecture Reference

See `docs/architecture.md` for full system design and `docs/architecture-diff.md` for OpenClaw comparison.
