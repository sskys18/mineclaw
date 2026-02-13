# Browser Automation

## Overview

OpenClaw includes a full browser automation system built on **Playwright**. Agents can browse the web, fill forms, take screenshots, generate PDFs, and interact with web applications.

**Directory**: `src/browser/`

---

## Architecture

```
+-------------------+     +-------------------+
|   Agent           |     |   Browser Server  |
|   (browser tool)  | --> |   (server.ts)     |
+-------------------+     +--------+----------+
                                   |
                          +--------v----------+
                          |  Playwright        |
                          |  Session Manager   |
                          |  (pw-session.ts)   |
                          +--------+-----------+
                                   |
                          +--------v-----------+
                          |  Chromium Browser   |
                          |  (headless/headed)  |
                          +--------------------+
```

---

## Key Files

| File | Purpose |
|------|---------|
| `pw-session.ts` | Playwright session management |
| `pw-ai.ts` | AI-specific tools (vision snapshots) |
| `pw-tools-core.ts` | Core browser interactions |
| `cdp.ts` | Chrome DevTools Protocol integration |
| `client.ts` | Browser client API |
| `chrome.ts` | Chrome-specific handling |
| `server.ts` | Browser server infrastructure |
| `control-auth.ts` | Authentication control |
| `extension-relay.ts` | Browser extension communication |

---

## Capabilities

### Navigation & Interaction
- Navigate to URLs
- Click elements (by selector, text, coordinates)
- Fill forms and type text
- Keyboard and mouse interactions
- Handle dialogs (alert, confirm, prompt)
- File upload

### Content Capture
- **Screenshots** - Full page or element-specific
- **AI Snapshots** - Accessibility tree for AI analysis
- **PDF Generation** - Save pages as PDF
- **DOM Inspection** - Read page content and structure

### Network & Storage
- Cookie management
- Local/session storage access
- Network request/response inspection
- Console message capture

### Advanced Features
- **Trace Recording** - Record browser sessions for debugging
- **Viewport Emulation** - Device simulation
- **Geolocation** - Location spoofing
- **Timezone** - Timezone simulation
- **Download Handling** - Track and manage file downloads

---

## Browser Session Lifecycle

```
1. Agent requests browser tool
2. Browser server launches Playwright
3. Chromium instance created (headless by default)
4. Session established with page context
5. Agent sends commands (navigate, click, fill, etc.)
6. Results returned (screenshots, text, status)
7. Session closed when agent finishes
```

---

## AI Vision Integration

**File**: `pw-ai.ts`

The browser can generate "AI snapshots" - accessibility tree representations that AI models can understand:

```
1. Agent navigates to page
2. Requests AI snapshot
3. Playwright extracts accessibility tree
4. Tree formatted for LLM consumption
5. Agent reasons about page structure
6. Agent decides next interaction
```

This enables agents to browse websites, fill out forms, extract data, and interact with web apps autonomously.

---

## Security

- **Sandboxed** - Browser runs in isolated Playwright context
- **Auth Control** - Managed authentication for target sites
- **Extension Relay** - Secure communication with browser extensions
- **Resource Limits** - Timeout and memory constraints
