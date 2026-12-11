#!/usr/bin/env sh
set -eu

BACKUP_DIR="${BACKUP_DIR:-/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y-%m-%d_%H-%M-%S)"
TARGET_ARCHIVE="${BACKUP_DIR}/gestion-${TIMESTAMP}.archive.gz"

if [ -z "${MONGO_URI:-}" ]; then
  echo "MONGO_URI is required" >&2
  exit 1
fi

mkdir -p "${BACKUP_DIR}"
mongodump --uri="${MONGO_URI}" --archive="${TARGET_ARCHIVE}" --gzip
find "${BACKUP_DIR}" -type f -name "gestion-*.archive.gz" -mtime +"${RETENTION_DAYS}" -delete
echo "Backup created: ${TARGET_ARCHIVE}"
