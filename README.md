# Mineclaw

Mineclaw is a self-hosted personal assistant gateway. It connects Telegram, a web panel, and CLI requests to configured language-model providers, with persistent sessions, searchable memory, tools, skills, hooks, and scheduled jobs.

It is useful when you want one local service to manage personal assistant conversations and explicitly configured automations. It is not a hosted service or a hardened multi-tenant platform.

## Features

- Providers include Anthropic, OpenAI, Google, DeepSeek, Groq, OpenRouter, Together, Fireworks, Moonshot, and Ollama.
- Telegram and a Lit-based web panel provide conversation interfaces; a CLI supports gateway, health, status, pairing, backup, and send operations.
- Sessions are persisted, and memory uses SQLite with vector and text search.
- Agents can use configured tools such as shell commands, browser access, web fetch, memory search, and channel messaging.
- Skills, hooks, and cron jobs extend the assistant workflow.

## Quick start

Requirements: Bun 1.1 or later. Docker and Tailscale are optional.

```sh
bun install
cp .env.example .env
```

Edit `.env` before starting. Set a unique `MINECLAW_TOKEN`, and set `MINECLAW_HOST=127.0.0.1` for local-only access. Do not keep the sample token value `changeme`.

Build, initialize the data directory, build the web panel if needed, and start the gateway:

```sh
bun run build
bun src/index.ts init
bun run ui:build
bun run start
```

The gateway listens on port 3100 by default. With the web panel built, open `http://127.0.0.1:3100/ui` from the same machine. Configure the provider keys you intend to use in `.env` or `~/.mineclaw/config.json5`.

To enable Telegram, create a bot with BotFather, set `TELEGRAM_BOT_TOKEN`, then set `telegram.enabled` and your Telegram numeric ID in `~/.mineclaw/config.json5`:

```json5
{
  telegram: {
    enabled: true,
    allowedUsers: [123456789]
  }
}
```

The gateway starts the Telegram adapter when enabled. For more setup choices, including Docker, webhook mode, Tailscale access, cron jobs, memory, and backups, see [`docs/setup.md`](docs/setup.md).

## Common commands

```sh
mineclaw init
mineclaw gateway
mineclaw health
mineclaw status
mineclaw send "message"
mineclaw backup
```

The `mineclaw` executable is provided by the package after building or installing it. During development, use the Bun entry point and scripts in `package.json`.

## Configuration and data

The main configuration is `~/.mineclaw/config.json5`; environment variables can supply provider keys and gateway settings. OpenAI OAuth credentials, when used, are stored under `~/.mineclaw/state/auth/`. The gateway keeps session and memory data locally under its Mineclaw data directory. Back up that data if you need to retain it across machine or disk failures.

Provider calls send the prompts and relevant context to the selected provider. Choose a provider whose data-handling terms fit the material you plan to use. Ollama is available as a local provider, but other configured providers are external services.

## Security and boundaries

- The default gateway host is `0.0.0.0`, which listens on network interfaces. Set it to `127.0.0.1` for local-only use, or deliberately restrict remote access to a private network such as a Tailscale tailnet.
- Configure a strong gateway token before exposing any interface. The gateway treats requests as authenticated when no token is configured. The example `MINECLAW_TOKEN=changeme` is a placeholder, not a secure credential.
- Do not port-forward the gateway to the public Internet. A token is not a substitute for network isolation or transport security.
- Telegram access is limited by the configured `allowedUsers`. Use explicit numeric IDs and keep the bot token private.
- The shell tool executes commands with the operating-system permissions of the Mineclaw process. The browser tool visits a supplied URL from the gateway host. Neither should be treated as a sandbox or enabled for untrusted users.
- The channel-send tool can send messages, and cron jobs can run prompts on a schedule. Limit tools per agent with the configured allow and deny lists, and review scheduled jobs and recipients.
- Sessions and memory persist locally. Protect the data directory, provider credentials, gateway token, and backups as private data.

For implementation details, see [`docs/architecture.md`](docs/architecture.md), [`docs/architecture/18-security.md`](docs/architecture/18-security.md), and [`docs/architecture/19-deployment.md`](docs/architecture/19-deployment.md).

## License

MIT