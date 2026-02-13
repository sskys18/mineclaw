# Skills System

## Overview

Skills are **installable tool packages** that extend agent capabilities. OpenClaw ships with 53+ built-in skills covering Apple ecosystem, web services, media, development tools, and more.

**Directory**: `skills/` (53 directories)
**Management**: `src/agents/skills.ts`

---

## How Skills Work

```
+-------------------+
|  Skills Directory  |
|  skills/           |
|  ~/.openclaw/skills/|
+--------+----------+
         |
+--------v----------+
|  Skill Loader      |
|  (agents/skills.ts)|
|  Filter by agent   |
|  include/exclude   |
+--------+-----------+
         |
+--------v-----------+
|  Skill Snapshot     |
|  Register tools    |
|  with agent session|
+---------------------+
```

---

## Skill Structure

Each skill is a directory containing:

```
my-skill/
├── SKILL.md           # Metadata in YAML frontmatter + docs
├── handler.ts         # Tool implementation
└── (optional files)
```

### SKILL.md Format

```yaml
---
name: my-skill
description: "Does something useful"
metadata:
  openclaw:
    emoji: "🛠️"
    tools: ["my-tool-name"]
    requires:
      bins: ["some-binary"]
      env: ["API_KEY"]
      os: ["darwin"]
---
# My Skill

Usage documentation...
```

---

## Built-in Skills (53+)

### Apple Ecosystem

| Skill | Purpose |
|-------|---------|
| `apple-notes` | Access and create Apple Notes |
| `apple-reminders` | Manage Apple Reminders |
| `things-mac` | Things 3 task management |

### Web Services

| Skill | Purpose |
|-------|---------|
| `github` | GitHub API interactions |
| `slack` | Slack API tools |
| `discord` | Discord API tools |
| `trello` | Trello board management |
| `notion` | Notion workspace tools |
| `spotify-player` | Spotify playback control |

### Media

| Skill | Purpose |
|-------|---------|
| `camsnap` | Camera snapshot capture |
| `gifgrep` | GIF search and retrieval |
| `peekaboo` | Screen peek/capture |
| `video-frames` | Extract frames from video |

### Utilities

| Skill | Purpose |
|-------|---------|
| `weather` | Weather information |
| `summarize` | Content summarization |
| `nano-banana-pro` | Nano Banana Pro tools |
| `healthcheck` | System health monitoring |
| `model-usage` | LLM usage tracking |
| `session-logs` | Session log viewer |

### Development

| Skill | Purpose |
|-------|---------|
| `coding-agent` | Code generation agent |
| `skill-creator` | Create new skills |

### Audio

| Skill | Purpose |
|-------|---------|
| `sonoscli` | Sonos speaker control |
| `sherpa-onnx-tts` | ONNX-based TTS |

---

## Agent Configuration

Skills are configured per-agent:

```json
{
  "agents": {
    "list": [
      {
        "id": "main",
        "skills": {
          "include": ["*"],        // Include all skills
          "exclude": ["camsnap"]   // Except specific ones
        }
      },
      {
        "id": "work",
        "skills": {
          "include": ["github", "slack", "trello"]  // Only these
        }
      }
    ]
  }
}
```

---

## Skill Management Commands

```bash
openclaw skills list              # List available skills
openclaw skills install <name>    # Install a skill
openclaw skills update <name>     # Update a skill
openclaw skills status            # Check skill status
```

### Gateway RPC

```
skills.status    - List skill status
skills.install   - Install a skill
skills.update    - Update a skill
```

---

## Security

**File**: `src/security/skill-scanner.ts`

Skills are scanned for security issues:
- Check for hardcoded secrets
- Validate binary requirements
- Verify OS compatibility
- Check environment variable requirements
