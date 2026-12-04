#!/usr/bin/env bash
set -euo pipefail

# Automated MySQL backup script for CoachingOS
# Configure via environment variables or /etc/coachingos-backup.env

BACKUP_DIR="${BACKUP_DIR:-/var/backups/coachingos}"
DB_NAME="${DB_NAME:-coachingos_db}"
DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-3306}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
MYSQL_DEFAULTS_FILE="${MYSQL_DEFAULTS_FILE:-/root/.my.cnf}"

mkdir -p "$BACKUP_DIR"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="${BACKUP_DIR}/${DB_NAME}_${TIMESTAMP}.sql.gz"

mysqldump \
  --defaults-extra-file="$MYSQL_DEFAULTS_FILE" \
  --host="$DB_HOST" \
  --port="$DB_PORT" \
  --single-transaction \
  --routines \
  --triggers \
  --no-tablespaces \
  "$DB_NAME" | gzip -9 > "$OUT_FILE"

chmod 600 "$OUT_FILE"

# Prune backups older than retention window
find "$BACKUP_DIR" -name "${DB_NAME}_*.sql.gz" -type f -mtime +"$RETENTION_DAYS" -delete

echo "[$(date -Iseconds)] Backup saved: $OUT_FILE"
