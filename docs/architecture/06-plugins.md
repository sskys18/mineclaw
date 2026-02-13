# Plugin System

## Overview

OpenClaw's plugin system provides extensibility for channels, tools, memory backends, auth providers, and HTTP handlers. Plugins are discovered, validated, and loaded at startup.

**Directory**: `src/plugins/` (46 files), `src/plugin-sdk/`

---

## Plugin Architecture

```
+-----------------------+
|   Plugin Discovery    |
|   (discovery.ts)      |
|   Scan directories:   |
|   - ~/.openclaw/plugins/
|   - extensions/       |
|   - workspace plugins |
+----------+------------+
           |
+----------v------------+
|   Manifest Registry   |
|   (manifest-registry) |
|   Read openclaw.plugin.json
|   Validate schemas    |
+----------+------------+
           |
+----------v------------+
|   Plugin Loader       |
|   (loader.ts)         |
|   Load via jiti (TS)  |
|   Validate config     |
|   Resolve enable state|
+----------+------------+
           |
+----------v------------+
|   Plugin Runtime      |
|   Registers:          |
|   - Channels          |
|   - Tools             |
|   - HTTP Handlers     |
|   - Providers         |
+-----------------------+
```

---

## Plugin Structure

Every plugin is a directory containing:

```
my-plugin/
├── openclaw.plugin.json    # Manifest (id, name, description, configSchema)
├── package.json            # npm package metadata
├── index.ts                # Entry point (default export)
└── src/                    # Implementation
    ├── channel.ts
    ├── tools.ts
    └── ...
```

### Manifest (`openclaw.plugin.json`)

```json
{
  "id": "my-plugin",
  "name": "My Plugin",
  "description": "Does something cool",
  "kind": "channel",
  "configSchema": {
    "type": "object",
    "properties": {
      "apiKey": { "type": "string" }
    }
  }
}
```

### Entry Point (`index.ts`)

```typescript
import type { OpenClawPluginApi } from "openclaw/plugin-sdk";

const plugin = {
  id: "my-plugin",
  name: "My Plugin",
  description: "Does something cool",
  configSchema: myConfigSchema(),
  register(api: OpenClawPluginApi) {
    // Register capabilities
    api.registerChannel({ plugin: myChannelPlugin });
    api.registerTool((ctx) => myTool(ctx));
    api.registerHttpHandler(myWebhookHandler);
  },
};

export default plugin;
```

---

## Plugin SDK API

**Package**: `openclaw/plugin-sdk`

### `api.registerChannel()`

Register a messaging channel plugin:

```typescript
api.registerChannel({
  plugin: {
    id: "my-channel",
    name: "My Channel",
    // ... channel adapter implementation
  },
});
```

### `api.registerTool()`

Register tools available to agents:

```typescript
api.registerTool((ctx) => {
  return {
    name: "my-tool",
    description: "Does something",
    execute: async (params) => { /* ... */ },
  };
});
```

### `api.registerHttpHandler()`

Register HTTP webhook handlers:

```typescript
api.registerHttpHandler(async (req, res) => {
  if (req.path === "/webhook/my-plugin") {
    // Handle webhook
  }
});
```

### `api.runtime`

Access runtime services:
- `api.runtime.tools.createMemorySearchTool()` - Memory search
- `api.runtime.tools.createMemoryGetTool()` - Memory retrieval

---

## Plugin Discovery

**File**: `src/plugins/discovery.ts`

Scans multiple directories for plugins:

1. **Bundled plugins**: `extensions/` directory (shipped with OpenClaw)
2. **User plugins**: `~/.openclaw/plugins/`
3. **Workspace plugins**: `<workspace>/plugins/`
4. **Extra paths**: Configured via `plugins.loadPaths`

### Discovery Algorithm

```
For each directory:
  1. Read directory entries
  2. For each subdirectory with package.json:
     a. Read openclaw.plugin.json manifest
     b. Derive plugin ID from package name
     c. Check for duplicate IDs (first wins)
     d. Add to candidate list
  3. For loose .ts/.js files:
     a. Use filename as ID hint
     b. Add to candidate list
```

---

## Plugin Loading

**File**: `src/plugins/loader.ts`

Uses **jiti** (TypeScript JIT compiler) to load plugins at runtime:

```
For each candidate:
  1. Load manifest from registry
  2. Check enable/disable state
  3. Validate config schema
  4. Load module via jiti
  5. Resolve export (default or named)
  6. Validate plugin kind (channel, memory, etc.)
  7. Handle memory slot selection (only one memory plugin active)
  8. Call register() with API
```

### Plugin Kinds

| Kind | Purpose |
|------|---------|
| `channel` | Messaging platform integration |
| `memory` | Memory/vector search backend |
| `auth` | Authentication provider |
| `tool` | Agent tool extension |
| (unset) | General-purpose plugin |

### Memory Slot

Only one memory plugin can be active. Selection via:

```json
{
  "plugins": {
    "slots": {
      "memory": "memory-core"
    }
  }
}
```

---

## Plugin Lifecycle

```
Discovery -> Manifest Load -> Config Validate -> Module Load -> Register -> Active
                                                                              |
                                                   Disabled/Error <-----------+
```

### States

| Status | Meaning |
|--------|---------|
| `active` | Plugin loaded and registered |
| `disabled` | Explicitly disabled or overridden |
| `error` | Failed to load (missing config, bad schema, load error) |

---

## Built-in Extensions (37)

See [10-extensions.md](./10-extensions.md) for the full list.
