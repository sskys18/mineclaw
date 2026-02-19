#!/usr/bin/env bash
# Daily gzip backup of memory.db + sessions.jsonl
# Usage: scripts/backup.sh [data_dir]
# Retention: 7 days

set -euo pipefail

DATA_DIR="${1:-${MINECLAW_DATA_DIR:-$HOME/.mineclaw}}"
BACKUP_DIR="$DATA_DIR/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
RETENTION_DAYS=7

mkdir -p "$BACKUP_DIR"

echo "Mineclaw backup: $TIMESTAMP"

# Backup memory database
MEMORY_DB="$DATA_DIR/memory/memory.db"
if [ -f "$MEMORY_DB" ]; then
  gzip -c "$MEMORY_DB" > "$BACKUP_DIR/memory_${TIMESTAMP}.db.gz"
  echo "  Backed up memory.db"
fi

# Backup sessions
SESSIONS="$DATA_DIR/state/sessions.jsonl"
if [ -f "$SESSIONS" ]; then
  gzip -c "$SESSIONS" > "$BACKUP_DIR/sessions_${TIMESTAMP}.jsonl.gz"
  echo "  Backed up sessions.jsonl"
fi

# Backup config
CONFIG="$DATA_DIR/config.json5"
if [ -f "$CONFIG" ]; then
  cp "$CONFIG" "$BACKUP_DIR/config_${TIMESTAMP}.json5"
  echo "  Backed up config.json5"
fi

# Backup device identity
IDENTITY="$DATA_DIR/state/identity/device.json"
if [ -f "$IDENTITY" ]; then
  cp "$IDENTITY" "$BACKUP_DIR/device_${TIMESTAMP}.json"
  echo "  Backed up device.json"
fi

# Clean up old backups
find "$BACKUP_DIR" -type f -mtime +$RETENTION_DAYS -delete 2>/dev/null || true
echo "  Cleaned backups older than ${RETENTION_DAYS} days"

echo "Backup complete: $BACKUP_DIR"
