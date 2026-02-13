# Mobile & Desktop Apps

## Overview

OpenClaw has native apps for **iOS**, **Android**, and **macOS**. These apps connect to the Gateway as "nodes", providing device-specific capabilities (camera, location, contacts) to AI agents.

**Directory**: `apps/`

---

## iOS App

**Directory**: `apps/ios/`
**Language**: Swift + SwiftUI
**Status**: Alpha

### Architecture

```
+-------------------+     WebSocket     +-------------------+
|  iOS App          | <-------------->  |  Gateway Server   |
|  (Node Client)    |                   |                   |
|                   |                   +-------------------+
|  Capabilities:    |
|  - Camera         |
|  - Location       |
|  - Photos         |
|  - Calendar       |
|  - Reminders      |
|  - Contacts       |
+-------------------+
```

### Key Files

| File | Purpose |
|------|---------|
| `Sources/OpenClawApp.swift` | Main app entry point |
| `Sources/RootView.swift` | Root view controller |
| `Sources/RootTabs.swift` | Tab navigation |
| `Sources/RootCanvas.swift` | Canvas view |

### Feature Modules

- **Calendar** - Access device calendar
- **Camera** - Photo/video capture
- **Contacts** - Contact list access
- **Device** - Device info and status
- **Gateway** - WebSocket connection management
- **Media** - Photo library access

### Connection Model

The iOS app acts as a "node" - it pairs with a Gateway instance and provides device capabilities. The agent can invoke these capabilities remotely (e.g., "take a photo", "check my calendar").

### Build System

- **xcodegen** - Project generation
- **Swift Package Manager** - Dependencies
- **Foreground-only** - Limited background execution

---

## Android App

**Directory**: `apps/android/`
**Language**: Kotlin + Jetpack Compose
**Status**: Beta

### Architecture

```
+-------------------+     WebSocket     +-------------------+
|  Android App      | <-------------->  |  Gateway Server   |
|  (Node Client)    |                   |                   |
|                   |                   +-------------------+
|  Capabilities:    |
|  - Camera         |
|  - Canvas/Chat UI |
|  - Screen Capture |
|  - Foreground Svc |
+-------------------+
```

### Key Files

| File | Purpose |
|------|---------|
| `MainActivity.kt` | Main activity |
| `MainViewModel.kt` | ViewModel (state management) |
| `NodeApp.kt` | Application class |
| `NodeRuntime.kt` | Node runtime environment |
| `NodeForegroundService.kt` | Persistent foreground service |
| `PermissionRequester.kt` | Permission handling |
| `ScreenCaptureRequester.kt` | Screen capture |

### Feature Modules

- **Chat** - Chat UI components
- **Gateway** - WebSocket connection
- **Node** - Node protocol implementation
- **Protocol** - Communication protocol
- **Tools** - Device tool implementations
- **UI** - Compose UI components
- **Voice** - Voice interaction

### Foreground Service

The Android app uses a foreground service to maintain a persistent WebSocket connection to the Gateway, even when the app is in the background.

### Discovery

Uses **mDNS** (Bonjour) to discover local Gateway instances on the network.

---

## macOS App

**Directory**: `apps/macos/`
**Language**: Swift + SwiftUI
**Status**: Production-ready

### Architecture

```
+-------------------+     IPC          +-------------------+
|  macOS App        | <------------>   |  Gateway (daemon) |
|  (Native UI)      |                  |                   |
|                   |                  +-------------------+
|  Components:      |
|  - OpenClaw       |
|  - OpenClawKit    |
|  - OpenClawIPC    |
|  - OpenClawProtocol|
|  - OpenClawMacCLI |
+-------------------+
```

### Components

| Component | Purpose |
|-----------|---------|
| `OpenClaw` | Main SwiftUI application |
| `OpenClawKit` | Shared framework (session, transport) |
| `OpenClawIPC` | Inter-process communication with Gateway |
| `OpenClawProtocol` | Protocol definitions |
| `OpenClawMacCLI` | CLI integration for macOS |

### Features

- Native macOS UI with SwiftUI
- IPC communication with Gateway daemon
- System service integration (launchd)
- Code signing and notarization
- Sparkle auto-updates (via appcast.xml)
- Menu bar integration

### Build & Distribution

- Code signing with Apple Developer certificate
- Notarization for Gatekeeper
- Sparkle framework for auto-updates
- `scripts/package-mac-app.sh` for packaging

---

## Shared App Code

**Directory**: `apps/shared/`

### OpenClawKit

Shared transport layer used by both iOS and macOS apps:

- **Session Key Management** - Consistent session key handling
- **WebSocket Communication** - Shared WebSocket client
- **Protocol Models** - Shared data model definitions

---

## Swabble (Swift Framework)

**Directory**: `Swabble/`
**Components**: SwabbleCore, SwabbleKit, swabble (CLI)

A Swift framework providing native iOS/macOS integration capabilities. Used internally by the iOS and macOS apps.

---

## Platform Support Matrix

| Platform | App Type | Connection | Status |
|----------|----------|------------|--------|
| macOS | Native (Swift) | IPC + WebSocket | Production |
| iOS | Native (Swift) | WebSocket (node) | Alpha |
| Android | Native (Kotlin) | WebSocket (node) | Beta |
| Web | Lit Components | HTTP + WebSocket | Production |
| Linux | CLI + TUI | Direct / WebSocket | Production |
| Windows | CLI + TUI | Direct / WebSocket | Supported |

---

## Device Pairing

**Directory**: `src/pairing/`

### Key Files

| File | Purpose |
|------|---------|
| `pairing-store.ts` | Pairing state storage |
| `pairing-messages.ts` | Pairing protocol messages |
| `pairing-labels.ts` | Pairing label management |

### Pairing Flow

```
1. Mobile app discovers Gateway via mDNS
2. App initiates pairing request
3. Gateway displays approval prompt
4. User approves on Gateway (CLI/TUI/Web)
5. Devices exchange identity certificates
6. App can now connect as authenticated node
```

---

## Daemon System

**Directory**: `src/daemon/`

Cross-platform background service management:

| File | Platform | Service Manager |
|------|----------|----------------|
| `launchd.ts` | macOS | launchd |
| `systemd.ts` | Linux | systemd |
| `schtasks.ts` | Windows | Task Scheduler |
| `launchd-plist.ts` | macOS | Plist generation |
| `systemd-unit.ts` | Linux | Unit file generation |
| `node-service.ts` | All | Node.js service wrapper |

### Commands

```bash
openclaw daemon install    # Install as system service
openclaw daemon start      # Start the service
openclaw daemon stop       # Stop the service
openclaw daemon status     # Check service status
openclaw daemon uninstall  # Remove the service
```
