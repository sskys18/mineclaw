# Security Architecture

## Overview

OpenClaw implements security at multiple levels: device identity, authentication, authorization, audit logging, content filtering, and tool execution approval.

**Directory**: `src/security/` (20 files)

---

## Device Identity

**File**: `src/infra/device-identity.ts`

Each device generates a unique identity:
- Self-signed TLS certificate
- Ed25519 key pair
- Stored in `~/.openclaw/`
- Used for device pairing and gateway auth

---

## Authentication

### Gateway Auth

```typescript
type AuthModel = {
  token: string;        // Static API token
  password?: string;    // Optional password
  deviceCert?: string;  // Device certificate
};
```

### Auth Methods

| Method | Use Case |
|--------|----------|
| Token + Password | CLI and API access |
| Device Certificate | Mobile app pairing |
| Ed25519 Signing | Cryptographic device auth |

### Role-Based Access

```typescript
type AuthRole = "operator" | "node";

type AuthScopes = {
  read: boolean;       // Read sessions, config
  write: boolean;      // Modify config, send messages
  approvals: boolean;  // Approve tool executions
  pairing: boolean;    // Pair new devices
  admin: boolean;      // Full administrative access
};
```

---

## Tool Execution Approval

**File**: `src/gateway/exec-approval-manager.ts`, `src/infra/exec-approvals.ts`

Dangerous tool executions require user approval:

```
1. Agent wants to execute bash command
2. Approval manager checks tool policy
3. If approval required, prompt sent to user
4. User approves/denies via CLI/TUI/Web
5. Execution proceeds or is blocked
```

### Tool Policy

```json
{
  "tools": {
    "allow": ["memory-search", "browser-navigate"],
    "deny": ["bash-rm", "network-scan"],
    "requireApproval": ["bash-exec", "file-write"]
  }
}
```

---

## Security Modules

### Audit Logging

**Files**: `audit.ts`, `audit-fs.ts`, `audit-extra.ts`

- File access audit trail
- Directory traversal monitoring
- Async and sync audit variants
- Structured JSONL audit logs

### Secret Comparison

**File**: `secret-equal.ts`

Constant-time string comparison to prevent timing attacks:

```typescript
function secretEqual(a: string, b: string): boolean {
  // Constant-time comparison
}
```

### Skill Scanner

**File**: `skill-scanner.ts`

Scans skills for potential security issues:
- Hardcoded API keys or tokens
- Suspicious binary requirements
- Unsafe environment variable usage

### External Content Filtering

**File**: `external-content.ts`

Filters and sanitizes content from external sources:
- URL validation
- Content type verification
- SSRF protection
- Input sanitization

### Windows ACL

**File**: `windows-acl.ts`

Windows-specific access control list management for config files and credentials.

---

## Network Security

### TLS

**Directory**: `src/infra/tls/`

- Self-signed certificate generation
- TLS termination at gateway
- Certificate pinning for device pairing

### SSRF Protection

Media fetching and link understanding validate URLs to prevent Server-Side Request Forgery:
- Block private/internal IP ranges
- Validate URL schemes (http/https only)
- Follow redirects cautiously

---

## Data Protection

### PII Redaction

**File**: `src/logging/redact.ts`

Automatically redacts sensitive data from logs:
- API keys
- Phone numbers
- Email addresses
- Authentication tokens

### Config File Security

- Config files stored with restrictive permissions
- Secrets can use environment variable references
- `.gitignore` patterns prevent accidental commits

---

## Security Best Practices

1. **Self-hosted** - All data stays on your devices
2. **No telemetry by default** - Opt-in diagnostics only
3. **Encryption in transit** - TLS for all network communication
4. **Approval workflows** - Dangerous operations require consent
5. **Audit trails** - Comprehensive logging of security events
6. **Principle of least privilege** - Scoped roles and tool policies
