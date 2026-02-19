# OpenClaw vs Mineclaw Architecture Diff

## Overview

Mineclaw replicates OpenClaw's architectural patterns but compressed from 1000+ files to ~102 source files. Same depth (gateway, multi-agent, web panel, device pairing, memory, browser, skills, hooks, cron), reduced breadth (one channel vs 10+, no mobile apps, no IDE bridge, no TUI).

## Side-by-Side Comparison

| Aspect | OpenClaw | Mineclaw |
|--------|----------|----------|
| **Total files** | 1000+ | ~102 server + ~17 UI |
| **Total LOC** | ~100K+ | ~13,200 |
| **Channels** | 10+ (Telegram, Discord, Slack, IRC, Matrix, WhatsApp, etc.) | 1 (Telegram) with abstraction for future |
| **Agents** | Multi-agent via pi-ai runtime | Multi-agent via Vercel AI SDK |
| **Gateway** | WebSocket + HTTP server | WebSocket + HTTP server (same pattern) |
| **UI** | Web panel + TUI + mobile apps | Web panel only (Lit 3.x) |
| **Auth** | Device pairing, certs, roles | Device pairing, Ed25519, roles (same) |
| **Config** | 133 files, hot-reload | 5 files, hot-reload (same pattern) |
| **Providers** | Custom pi-ai abstraction (323 files) | Vercel AI SDK (3 files) |
| **Memory** | 2000+ LOC, 3 embedding providers | ~2200 LOC, contextual retrieval + reranking + decay |
| **CLI** | 113 files, 190 commands | 1 file, 8 commands |
| **Plugins** | jiti dynamic loading, 46 files | Compile-time loading, no plugin system |
| **Skills** | 53 built-in | 2 built-in (weather, github) |
| **Extensions** | 37 packages | None |

## What Was Kept 1:1 and Why

### Gateway RPC Protocol
OpenClaw's `RequestFrame`/`ResponseFrame`/`EventFrame` pattern is the architectural core. It enables web panel communication, device pairing, and any future client. Mineclaw uses identical frame types:

```typescript
// Same in both
{ type: 'req', id: string, method: string, params?: unknown }
{ type: 'res', id: string, ok: boolean, payload?: unknown, error?: ErrorShape }
{ type: 'event', event: string, payload?: unknown, seq?: number }
```

### Session Key Format
`agent:{id}:{channel}:{peerKind}:{peerId}` - Elegant, deterministic, debuggable. Enables multi-agent routing with per-peer session isolation.

### Event Stream Lifecycle
`START -> CHUNK -> TOOL -> COMPLETE` - Required for streaming to both Telegram (editMessageText) and web panel (WebSocket events).

### Device Identity (Ed25519)
SHA-256 fingerprint of public key. Proper auth for home server access without relying on third-party auth providers.

### Device Pairing Flow
`discover -> request -> approve -> exchange` - Secure device onboarding that works over local network.

### Hierarchical Route Resolution
`peer -> guild -> team -> account -> channel -> default` - Multi-agent routing. Mineclaw simplifies to `peer -> channel -> default` (no guilds/teams needed for Telegram-only).

### JSONL Session Persistence
Append-only, crash-safe. No data loss on unexpected shutdown.

### Config Hot-Reload
chokidar file watcher + validation + broadcast. Change config without restart.

### Hybrid Memory Search
Vector + BM25 + Reciprocal Rank Fusion. Best of both search worlds.

### Channel Abstraction
`ChannelPlugin` interface enabling future channel additions without core changes.

### SKILL.md / HOOK.md Discovery
Same extensibility pattern. Drop a directory with a SKILL.md or HOOK.md file.

## What Was Simplified

### Providers: 300+ files -> 3 files
OpenClaw has `@mariozechner/pi-ai` + custom provider adapters totaling ~300 files. Mineclaw uses Vercel AI SDK which provides `streamText()`, `generateText()`, tool calling, and official adapters for all major providers out of the box. The `create-model.ts` factory resolves any `provider:model` string to an AI SDK `LanguageModel`.

### Telegram: 88 files -> 4 files
OpenClaw wraps the raw Telegram Bot API with custom streaming logic across 88 files. Mineclaw uses grammY, which handles the Telegram complexity, reducing the adapter to 4 files focused on business logic (routing, commands, streaming UX, media).

### CLI: 113 files, 190 commands -> 1 file, 8 commands
OpenClaw has a full CLI framework with 190 commands for managing every aspect. Mineclaw has `gateway`, `init`, `config`, `health`, `status`, `send`, `pair`, and `backup`.

### Config: 133 files -> 5 files
OpenClaw's config system handles 10+ channel configs, plugin configs, extension configs, etc. Mineclaw has one Zod schema covering all config with JSON5 file loading and env var overrides.

### Memory: Same LOC, Enhanced
OpenClaw's memory system is ~2000 LOC. Mineclaw's is ~2200 LOC but adds contextual retrieval (Anthropic-style), Gemini Flash reranking, exponential decay scoring, and session compression.

## What Was Omitted and Why

| Omitted | Reason |
|---------|--------|
| ACP Bridge (IDE integration) | Not needed for personal assistant use case |
| TUI | Web panel sufficient for a home server |
| Native mobile apps | Access via Telegram mobile app |
| Canvas host | Not needed |
| Polls, TTS, voice calls | Complexity without proportional value for personal use |
| Auto-update system | Docker handles updates |
| Onboarding wizard | Manual config is fine for personal project |
| 37 extension packages | Start minimal, add as needed |
| 53 built-in skills | Start with 2, add as needed |
| Plugin system (jiti) | Compile-time loading is simpler; no need for runtime plugin discovery |

## Key Technology Swaps

### pi-ai -> Vercel AI SDK
OpenClaw's custom AI runtime handles provider abstraction, streaming, and tool calling across ~300 files. Vercel AI SDK provides the same capabilities as a library. This is the single biggest reduction.

### Raw Telegram API -> grammY
Same pattern - use a battle-tested library instead of custom code.

### TypeBox (schemas) -> Zod
OpenClaw uses `@sinclair/typebox` for JSON Schema validation. Mineclaw uses Zod for TypeScript-native validation with better DX.

## Data Flow

### OpenClaw
```
Channel -> Plugin -> EventBridge -> Router -> Agent(pi-ai) -> Provider -> LLM
                                                     ^
                                                     |
                                              SessionStore + Memory
```

### Mineclaw
```
Channel -> MessageHandler -> RouteResolver -> AgentRunner(AI SDK) -> Provider -> LLM
                                                    ^
                                                    |
                                             SessionStore + Memory
```

The flow is identical. The implementation is compressed.
