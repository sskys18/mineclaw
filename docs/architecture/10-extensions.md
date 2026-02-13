# Extensions

## Overview

Extensions are plugin packages that ship with OpenClaw or are installed separately. There are **37 extensions** covering messaging channels, auth providers, memory backends, voice, and utilities.

**Directory**: `extensions/`

---

## Extension Categories

### Messaging Channel Extensions

| Extension | Platform | Key Features |
|-----------|----------|-------------|
| `discord` | Discord | Channel plugin, slash commands, threads, guilds |
| `telegram` | Telegram | Bot API, inline keyboards, media groups |
| `slack` | Slack | Socket Mode, threads, blocks, mentions |
| `signal` | Signal | Signal CLI bridge, encrypted messaging |
| `imessage` | iMessage | macOS native, Tapback reactions |
| `whatsapp` | WhatsApp | Baileys, QR login, media, groups |
| `line` | LINE | Messaging API, rich menus, Flex messages |
| `feishu` | Feishu/Lark | Channel + doc/wiki/drive/bitable tools |
| `googlechat` | Google Chat | Workspace integration |
| `msteams` | Microsoft Teams | Teams Bot Framework |
| `matrix` | Matrix/Element | Decentralized messaging |
| `mattermost` | Mattermost | Open-source Slack alternative |
| `irc` | IRC | Internet Relay Chat |
| `nostr` | Nostr | Decentralized social protocol |
| `nextcloud-talk` | Nextcloud Talk | Nextcloud integration |
| `tlon` | Tlon (Urbit) | Urbit messaging |
| `twitch` | Twitch | Live stream chat |
| `bluebubbles` | BlueBubbles | iMessage relay (macOS app) |
| `zalo` | Zalo | Vietnamese messaging |
| `zalouser` | Zalo (User) | Zalo user-level integration |

### Auth Provider Extensions

| Extension | Provider | Purpose |
|-----------|----------|---------|
| `google-antigravity-auth` | Google | Google Antigravity auth flow |
| `google-gemini-cli-auth` | Google Gemini | CLI-based Gemini auth |
| `minimax-portal-auth` | MiniMax | MiniMax portal auth |
| `qwen-portal-auth` | Qwen | Alibaba Qwen portal auth |

### Memory Extensions

| Extension | Backend | Purpose |
|-----------|---------|---------|
| `memory-core` | File-backed | File-based memory search (default) |
| `memory-lancedb` | LanceDB | Vector database memory backend |

### Voice Extensions

| Extension | Purpose |
|-----------|---------|
| `voice-call` | Voice call integration (WebRTC/SIP) |
| `talk-voice` | Voice communication channel |

### Utility Extensions

| Extension | Purpose |
|-----------|---------|
| `copilot-proxy` | GitHub Copilot API proxy |
| `device-pair` | Device pairing protocol |
| `diagnostics-otel` | OpenTelemetry diagnostics |
| `llm-task` | LLM task execution framework |
| `lobster` | Lobster integration (branding) |
| `open-prose` | Prose editing tools |
| `phone-control` | Phone device control |

---

## Extension Structure

Every extension follows the same pattern:

```
extension-name/
├── openclaw.plugin.json    # Plugin manifest
├── package.json            # npm metadata
├── index.ts                # Entry point with register()
└── src/                    # Implementation
    ├── channel.ts          # Channel adapter (if messaging)
    ├── monitor.ts          # Message monitoring
    ├── runtime.ts          # Runtime context
    ├── send.ts             # Outbound messaging
    ├── media.ts            # Media handling
    └── ...
```

---

## Extension Patterns

### Simple Channel Extension (e.g., Signal)

```typescript
import type { OpenClawPluginApi } from "openclaw/plugin-sdk";
import { emptyPluginConfigSchema } from "openclaw/plugin-sdk";

const plugin = {
  id: "signal",
  name: "Signal",
  description: "Signal channel plugin",
  configSchema: emptyPluginConfigSchema(),
  register(api: OpenClawPluginApi) {
    api.registerChannel({ plugin: signalPlugin });
  },
};
export default plugin;
```

### Rich Channel Extension (e.g., Feishu)

```typescript
const plugin = {
  id: "feishu",
  name: "Feishu",
  description: "Feishu/Lark channel plugin",
  configSchema: emptyPluginConfigSchema(),
  register(api: OpenClawPluginApi) {
    setFeishuRuntime(api.runtime);
    api.registerChannel({ plugin: feishuPlugin });
    // Additional tools beyond messaging
    registerFeishuDocTools(api);     // Document tools
    registerFeishuWikiTools(api);    // Wiki tools
    registerFeishuDriveTools(api);   // Drive/file tools
    registerFeishuPermTools(api);    // Permission tools
    registerFeishuBitableTools(api); // Spreadsheet tools
  },
};
```

### Memory Extension (e.g., memory-core)

```typescript
const plugin = {
  id: "memory-core",
  name: "Memory (Core)",
  description: "File-backed memory search tools and CLI",
  kind: "memory",
  configSchema: emptyPluginConfigSchema(),
  register(api: OpenClawPluginApi) {
    api.registerTool((ctx) => {
      const searchTool = api.runtime.tools.createMemorySearchTool({ ... });
      const getTool = api.runtime.tools.createMemoryGetTool({ ... });
      return [searchTool, getTool];
    });
  },
};
```

### Webhook Extension (e.g., BlueBubbles)

```typescript
const plugin = {
  id: "bluebubbles",
  name: "BlueBubbles",
  description: "BlueBubbles channel plugin (macOS app)",
  register(api: OpenClawPluginApi) {
    setBlueBubblesRuntime(api.runtime);
    api.registerChannel({ plugin: bluebubblesPlugin });
    api.registerHttpHandler(handleBlueBubblesWebhookRequest);  // Webhook
  },
};
```

---

## Extension Discovery

Extensions are discovered from:

1. **Bundled**: `extensions/` directory (shipped with OpenClaw)
2. **User-installed**: `~/.openclaw/plugins/`
3. **Workspace**: `<workspace>/plugins/`
4. **npm packages**: With `openclaw` field in `package.json`

### Enable/Disable

```json
{
  "plugins": {
    "entries": {
      "discord": { "enabled": true },
      "telegram": { "enabled": true },
      "matrix": { "enabled": false }
    }
  }
}
```
