# LLM Providers

## Overview

The provider system abstracts multiple LLM APIs behind a unified interface, enabling model selection, fallback chains, and provider-agnostic agent execution.

**Directory**: `src/providers/`

---

## Supported Providers

| Provider | Models | Auth Method |
|----------|--------|-------------|
| **Anthropic** | Claude 3.5 Sonnet, Claude 3 Opus, Claude 3 Haiku | API key |
| **OpenAI** | GPT-4, GPT-4 Turbo, GPT-4o | API key |
| **Google Gemini** | Gemini Pro, Gemini Ultra | OAuth / API key |
| **AWS Bedrock** | Claude, Titan, Llama | AWS credentials |
| **GitHub Copilot** | GPT-4, Claude (via Copilot proxy) | GitHub OAuth |
| **Ollama** | Any local model (Llama, Mistral, etc.) | Local (no auth) |
| **Custom/Plugin** | Any provider via plugin SDK | Plugin-defined |

---

## Provider Abstraction

Each provider implements:

1. **Authentication** - OAuth, API key, or credential-based
2. **Model Catalog** - List available models with capabilities
3. **Message Conversion** - Normalize to provider format
4. **Streaming** - Stream tokens as they're generated
5. **Tool Calling** - Support function calling / tool use
6. **Fallback** - Graceful degradation on failure

---

## Auth Profiles

Multiple credentials per provider enable:
- **Key Rotation** - Distribute load across API keys
- **Failure Cooldown** - Temporarily disable failing keys
- **Priority Ordering** - Prefer specific keys
- **Per-Session Override** - Different keys for different agents

```json
{
  "providers": {
    "anthropic": {
      "profiles": [
        { "id": "primary", "apiKey": "sk-ant-..." },
        { "id": "backup", "apiKey": "sk-ant-...", "priority": 2 }
      ]
    }
  }
}
```

---

## Model Fallback Chain

```
Primary Model (e.g., claude-3-5-sonnet)
  |-- fails -->
Fallback 1 (e.g., gpt-4o)
  |-- fails -->
Fallback 2 (e.g., gemini-pro)
  |-- fails -->
Error reported to user
```

---

## Bedrock Discovery

**File**: `src/agents/bedrock-discovery.ts`

Automatically discovers available models in AWS Bedrock accounts.

---

## Copilot Proxy

**Extension**: `extensions/copilot-proxy/`

Routes requests through GitHub Copilot's API, enabling use of Copilot's model access without separate API keys.

---

## Custom Providers via Plugins

Plugins can register custom providers using the Plugin SDK:

```typescript
const plugin = {
  id: "my-provider",
  register(api: OpenClawPluginApi) {
    api.registerProvider({
      id: "my-llm",
      name: "My Custom LLM",
      authenticate: async () => { /* ... */ },
      complete: async (messages, options) => { /* ... */ },
    });
  },
};
```
