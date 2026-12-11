#!/usr/bin/env bash
set -euo pipefail
umask 077

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL e obbligatoria; nessun host/password di default e ammesso." >&2
  exit 2
fi

BACKUP_DIR="${BACKUP_DIR:-$HOME/ortomio-backups}"
PG_DUMP_BIN="${PG_DUMP_BIN:-pg_dump}"
PG_RESTORE_BIN="${PG_RESTORE_BIN:-pg_restore}"
PSQL_BIN="${PSQL_BIN:-psql}"
SERVER_MAJOR="$($PSQL_BIN "$DATABASE_URL" -Atc 'show server_version_num' | awk '{print int($1/10000)}')"
DUMP_MAJOR="$($PG_DUMP_BIN --version | awk '{print $3}' | cut -d. -f1)"
if [[ "$SERVER_MAJOR" != "$DUMP_MAJOR" ]]; then
  echo "Versione client/server non allineata: pg_dump $DUMP_MAJOR, server $SERVER_MAJOR." >&2
  exit 3
fi
mkdir -p "$BACKUP_DIR"
BACKUP_FILE="${1:-$BACKUP_DIR/ortomio_$(date -u +%Y%m%dT%H%M%SZ).dump}"
if [[ -e "$BACKUP_FILE" || -e "$BACKUP_FILE.sha256" ]]; then
  echo "Esiste già un archivio o un checksum con questo nome." >&2
  exit 2
fi
stage=$(mktemp -d "$(dirname "$BACKUP_FILE")/.ortomio-backup.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
"$PG_DUMP_BIN" "$DATABASE_URL" --format=custom --file="$stage/archive"
"$PG_RESTORE_BIN" --list "$stage/archive" >/dev/null
"$PG_RESTORE_BIN" --file=/dev/null "$stage/archive"
hash=$(shasum -a 256 < "$stage/archive" | awk '{print $1}')
printf '%s  %s\n' "$hash" "$BACKUP_FILE" > "$stage/checksum"
ln "$stage/archive" "$BACKUP_FILE"
ln "$stage/checksum" "$BACKUP_FILE.sha256"
echo "$BACKUP_FILE"
