# Deployment & Infrastructure

## Overview

OpenClaw supports multiple deployment models: standalone CLI, Docker container, system daemon, native apps, and cloud platforms (Fly.io, Render).

---

## Deployment Models

### 1. Standalone CLI

Run directly from the terminal:

```bash
openclaw gateway           # Start gateway server
openclaw agent "hello"     # Run a single agent command
```

### 2. System Daemon

**Directory**: `src/daemon/`

Install as a background service:

```bash
openclaw daemon install    # Install as system service
openclaw daemon start      # Start the daemon
openclaw daemon status     # Check status
```

| Platform | Service Manager | Config File |
|----------|----------------|-------------|
| macOS | launchd | LaunchAgent plist |
| Linux | systemd | Unit file |
| Windows | Task Scheduler | Scheduled task |

### 3. Docker Container

**Files**: `Dockerfile`, `docker-compose.yml`, `docker-setup.sh`

```dockerfile
# Multi-stage production build
FROM node:22-slim
# Install dependencies, build, run as non-root
# Default: gateway server on loopback
```

```bash
docker compose up -d       # Start with Docker Compose
```

### 4. Cloud Platforms

#### Fly.io

**File**: `fly.toml`

```bash
fly deploy                 # Deploy to Fly.io
```

#### Render

**File**: `render.yaml`

Render blueprint for automated deployment.

### 5. Native Apps

| Platform | Distribution |
|----------|-------------|
| macOS | DMG with Sparkle auto-update |
| iOS | TestFlight / App Store |
| Android | APK / Play Store |

---

## Docker Architecture

### Dockerfile

```
Stage 1: Build
  - Install pnpm
  - Install dependencies
  - Build TypeScript

Stage 2: Runtime
  - Minimal Node.js image
  - Copy built artifacts
  - Run as non-root user
  - Expose gateway port
```

### Sandbox Containers

**Files**: `Dockerfile.sandbox`, `Dockerfile.sandbox-browser`

Specialized containers for sandboxed tool execution:
- `Dockerfile.sandbox` - Minimal sandbox for bash tools
- `Dockerfile.sandbox-browser` - Includes Playwright browsers

### Docker Compose

```yaml
services:
  openclaw:
    build: .
    ports:
      - "4080:4080"
    volumes:
      - openclaw-data:/home/openclaw/.openclaw
    environment:
      - OPENCLAW_GATEWAY_BIND=0.0.0.0
```

---

## Configuration for Deployment

### Environment Variables

Key env vars for deployment:

| Variable | Purpose |
|----------|---------|
| `OPENCLAW_GATEWAY_BIND` | Bind address (default: 127.0.0.1) |
| `OPENCLAW_GATEWAY_PORT` | Port (default: 4080) |
| `OPENCLAW_CONFIG_DIR` | Config directory |
| `OPENCLAW_DATA_DIR` | Data directory |

### Network Configuration

```json
{
  "gateway": {
    "bind": "0.0.0.0",
    "port": 4080,
    "tls": {
      "enabled": true,
      "cert": "/path/to/cert.pem",
      "key": "/path/to/key.pem"
    }
  }
}
```

---

## Build System

### TypeScript Compilation

**Config**: `tsconfig.json`, `tsdown.config.ts`

- **tsdown** (Rolldown-based) for production builds
- **jiti** for runtime TypeScript loading (plugins)
- Multiple tsconfig variants for different targets

### Monorepo

**Config**: `pnpm-workspace.yaml`

```yaml
packages:
  - 'packages/*'
  - 'extensions/*'
  - 'ui'
```

### Scripts

**Directory**: `scripts/`

Build and deployment scripts:
- Package macOS app
- Generate certificates
- Setup development environment
- Run E2E tests

---

## Testing Infrastructure

### Test Suites

| Suite | Config | Purpose |
|-------|--------|---------|
| Unit | `vitest.config.ts` | Core unit tests |
| E2E | `vitest.e2e.config.ts` | End-to-end tests |
| Extensions | `vitest.extensions.config.ts` | Extension tests |
| Gateway | `vitest.gateway.config.ts` | Gateway integration |
| Live | `vitest.live.config.ts` | Real provider API tests |

### Coverage Requirements

- **Lines**: 70%
- **Branches**: 70%
- **Functions**: 70%
- **Statements**: 70%

### Docker-based Testing

```bash
pnpm test:docker:gateway    # Gateway integration tests in Docker
pnpm test:docker:e2e        # Full E2E tests in Docker
```

---

## Data Persistence

| Data | Location | Format |
|------|----------|--------|
| Configuration | `~/.openclaw/config.json` | JSON5 |
| Sessions | `~/.openclaw/state/sessions.jsonl` | JSONL |
| Memory DB | `~/.openclaw/memory/memory.db` | SQLite |
| Media Cache | `~/.openclaw/media/` | Files |
| Logs | `~/.openclaw/logs/` | JSONL |
| Hooks | `~/.openclaw/hooks/` | TS/JS |
| Skills | `~/.openclaw/skills/` | Directories |
| Device Identity | `~/.openclaw/identity/` | Certs/Keys |
| WhatsApp Auth | `~/.openclaw/wa-auth/` | Session data |

---

## Discovery

### Bonjour/mDNS

**File**: `src/infra/bonjour.ts`

The gateway advertises itself on the local network via mDNS, enabling automatic discovery by iOS/Android apps.

### Tailscale

For remote device discovery across networks.

---

## Auto-Updates

### macOS App

**File**: `appcast.xml`

Uses Sparkle framework for automatic updates:
- Check for updates on launch
- Download and install in background
- Signed updates with EdDSA

### CLI

```bash
openclaw update            # Self-update CLI
```
