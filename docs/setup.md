# Mineclaw Setup Guide

## Prerequisites

- [Bun](https://bun.sh) 1.1+
- (Optional) Docker for deployment
- (Optional) Tailscale for secure remote access

## Installation

```bash
# Clone and install
cd mineclaw
bun install

# Build TypeScript
bun run build

# Build web panel
bun run ui:build
```

## Initial Setup

```bash
# Initialize data directory (~/.mineclaw/)
bun src/index.ts init

# Edit config
$EDITOR ~/.mineclaw/config.json5
```

## Configuration

### Provider API Keys

Set in `.env` or `~/.mineclaw/config.json5`:

```bash
# .env
ANTHROPIC_API_KEY=sk-ant-...
OPENAI_API_KEY=sk-...
GOOGLE_GENERATIVE_AI_API_KEY=AI...
```

Providers auto-register from env vars. No config needed if keys are set.

### Agent Config

Edit `~/.mineclaw/config.json5`:

```json5
{
  agents: {
    default: "main",
    list: [
      {
        id: "main",
        displayName: "Mineclaw",
        model: "claude-sonnet-4-20250514",
        systemPrompt: "You are Mineclaw, a helpful personal AI assistant.",
        maxSteps: 10,
        fallbackModels: ["gpt-4o", "gemini-2.0-flash"]
      }
    ]
  }
}
```

### Gateway Auth

```json5
{
  gateway: {
    port: 3100,
    token: "your-secret-token"  // or set MINECLAW_TOKEN env var
  }
}
```

## Telegram Bot Setup

1. Create a bot via [@BotFather](https://t.me/BotFather)
2. Copy the bot token
3. Set in `.env` or config:

```bash
TELEGRAM_BOT_TOKEN=123456:ABC-DEF1234...
```

```json5
{
  telegram: {
    enabled: true,
    allowedUsers: [123456789],  // Your Telegram user ID
  }
}
```

4. Start the gateway - the bot will start automatically

### Webhook Mode (Optional)

For production with a public URL:

```json5
{
  telegram: {
    enabled: true,
    webhook: {
      enabled: true,
      url: "https://your-domain.com/telegram/webhook",
      secretToken: "random-secret"
    }
  }
}
```

## Running

### Development

```bash
bun run dev
```

### Production

```bash
bun run start
```

### Docker

```bash
# Build and run
docker compose up -d

# View logs
docker compose logs -f mineclaw
```

### Docker Compose with .env

Create `.env`:
```bash
ANTHROPIC_API_KEY=sk-ant-...
TELEGRAM_BOT_TOKEN=123456:ABC-...
MINECLAW_TOKEN=your-secret
```

```bash
docker compose up -d
```

## Tailscale (Recommended for Remote Access)

Instead of port forwarding, use Tailscale for secure access:

```bash
# Install Tailscale on your server
curl -fsSL https://tailscale.com/install.sh | sh
tailscale up

# Access from any device on your tailnet
# http://your-server:3100/ui
```

No port forwarding, no dynamic DNS, no TLS certificates needed.

## Memory System

Memory is enabled by default using OpenAI embeddings.

```json5
{
  memory: {
    enabled: true,
    embeddingProvider: "openai",     // Primary
    // Falls back to Ollama if OpenAI fails
    ollamaModel: "nomic-embed-text", // Fallback
    decayHalfLifeDays: 30,
    compressionAfterDays: 14,
    reranker: {
      enabled: true,
      model: "gemini-2.0-flash"
    }
  }
}
```

## Cron Jobs

```json5
{
  cron: {
    jobs: [
      {
        id: "morning-brief",
        schedule: "0 8 * * *",
        prompt: "Give me a morning briefing: weather in Tokyo, top tech news headlines.",
        channel: "telegram",
        peer: "123456789",
        enabled: true
      }
    ]
  }
}
```

## Backups

Run daily:
```bash
scripts/backup.sh
```

Or add to crontab:
```bash
0 3 * * * /path/to/mineclaw/scripts/backup.sh
```

Backups go to `~/.mineclaw/backups/` with 7-day retention.

## CLI Commands

```bash
mineclaw gateway          # Start gateway server
mineclaw init             # Initialize data directory
mineclaw config           # Show current config
mineclaw health           # Check gateway health
mineclaw status           # Get system status
mineclaw send "message"   # Send a chat message
mineclaw pair             # Request device pairing
mineclaw backup           # Run backup
```

## Verification Checklist

1. `mineclaw gateway` starts without errors
2. `http://localhost:3100/api/health` returns OK
3. Web panel loads at `http://localhost:3100/ui`
4. WebSocket connects and `health` RPC returns
5. Chat works via web panel
6. Telegram bot responds to messages
7. Memory search returns relevant results
8. Cron jobs fire on schedule
