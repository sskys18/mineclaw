# ACP Bridge (Agent Client Protocol)

## Overview

The ACP bridge enables **IDE integration** (Zed, VS Code, JetBrains) via the Agent Client Protocol standard. It translates ACP commands over stdio (NDJSON) into Gateway WebSocket sessions.

**Directory**: `src/acp/`

---

## Architecture

```
+------------------+     stdio (NDJSON)     +------------------+
|   IDE (Zed,      | <------------------->  |   ACP Server     |
|   VS Code, etc.) |                        |                  |
+------------------+                        +--------+---------+
                                                     |
                                              WebSocket
                                                     |
                                            +--------v---------+
                                            |   Gateway         |
                                            |   (chat.send,     |
                                            |    sessions, etc.) |
                                            +-------------------+
```

---

## Key Files

| File | Purpose |
|------|---------|
| `server.ts` | ACP server - accepts stdio NDJSON commands |
| `client.ts` | ACP client for IDE-side integration |
| `translator.ts` | `AcpGatewayAgent` - core bridge logic |
| `session-mapper.ts` | Maps ACP session IDs to Gateway session keys |
| `event-mapper.ts` | Translates Gateway events to ACP notifications |

---

## Core Class: AcpGatewayAgent

The `AcpGatewayAgent` implements the ACP Agent interface and bridges to the Gateway:

```typescript
class AcpGatewayAgent {
  // Receives ACP prompt
  async handlePrompt(prompt: AcpPrompt): Promise<void> {
    // Translate to Gateway chat.send
    await this.gatewayClient.send("chat.send", {
      sessionKey: this.resolveSessionKey(prompt.sessionId),
      message: prompt.content,
    });
  }

  // Streams Gateway events back as ACP notifications
  handleGatewayEvent(event: EventFrame): void {
    this.emit("notification", translateToAcp(event));
  }
}
```

---

## Session Mapping

ACP session IDs are mapped to Gateway session keys:

| ACP Session ID | Gateway Session Key |
|----------------|-------------------|
| `acp:<uuid>` | `agent:main:acp:<uuid>` |
| `agent:main:main` | `agent:main:main` |
| Custom label | `agent:main:<label>` |

This enables IDE reconnection to the same transcript across sessions.

---

## Protocol Flow

```
1. IDE launches OpenClaw ACP server via stdio
2. IDE sends ACP "prompt" request
3. ACP server translates to Gateway "chat.send" RPC
4. Gateway executes agent and streams events
5. ACP server translates events to ACP notifications
6. IDE renders streaming response
```

---

## Supported IDEs

- **Zed** - Primary supported IDE
- **VS Code** - Via ACP extension
- **JetBrains** - Planned support
