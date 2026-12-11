#!/usr/bin/env bash
set -euo pipefail

if [[ "${ALLOW_RESTORE:-}" != "yes" ]]; then
  echo "Restore bloccato: impostare ALLOW_RESTORE=yes su un database staging esplicito." >&2
  exit 2
fi
if [[ -z "${RESTORE_DATABASE_URL:-}" || -z "${1:-}" ]]; then
  echo "Uso: RESTORE_DATABASE_URL=... ALLOW_RESTORE=yes $0 backup.dump" >&2
  exit 2
fi
if [[ ! -f "$1" ]]; then
  echo "Backup non trovato: $1" >&2
  exit 2
fi
if [[ -n "${SOURCE_DATABASE_URL:-}" && "$SOURCE_DATABASE_URL" == "$RESTORE_DATABASE_URL" ]]; then
  echo "Restore bloccato: source e target coincidono." >&2
  exit 2
fi

PG_RESTORE_BIN="${PG_RESTORE_BIN:-pg_restore}"
PSQL_BIN="${PSQL_BIN:-psql}"
SERVER_MAJOR="$($PSQL_BIN "$RESTORE_DATABASE_URL" -Atc 'show server_version_num' | awk '{print int($1/10000)}')"
RESTORE_MAJOR="$($PG_RESTORE_BIN --version | awk '{print $3}' | cut -d. -f1)"
if [[ "$SERVER_MAJOR" != "$RESTORE_MAJOR" ]]; then
  echo "Versione client/server non allineata: pg_restore $RESTORE_MAJOR, server $SERVER_MAJOR." >&2
  exit 3
fi

archive=$1
if [[ ! -f "$archive.sha256" ]]; then
  echo "Checksum assente per il backup." >&2
  exit 2
fi
expected=$(awk 'NR == 1 {print $1}' "$archive.sha256")
actual=$(shasum -a 256 < "$archive" | awk '{print $1}')
if [[ ! "$expected" =~ ^[[:xdigit:]]{64}$ || "$expected" != "$actual" ]]; then
  echo "Checksum del file di ripristino non valido." >&2
  exit 2
fi

toc=$("$PG_RESTORE_BIN" --list "$archive")
if ! grep -Eq ' TABLE public gardens ' <<< "$toc"; then
  echo "Tabella public.gardens assente nell’archivio." >&2
  exit 2
fi
if ! grep -Eq ' ACL public (TABLE|FUNCTION) ' <<< "$toc"; then
  echo "Archivio privo degli ACL applicativi richiesti da OrtoMio." >&2
  exit 2
fi

# Per il ripristino completo si usa un database nuovo da template0.
# I ruoli e le estensioni Supabase devono essere disponibili sul cluster target.
target_empty=$("$PSQL_BIN" "$RESTORE_DATABASE_URL" -XAt -v ON_ERROR_STOP=1 -c "
  select not exists (select from pg_default_acl) and not exists (
    select from pg_namespace
    where nspname not in ('public', 'information_schema') and nspname !~ '^pg_'
  ) and not exists (
    select from pg_class where relnamespace = 'public'::regnamespace
  ) and not exists (
    select from pg_proc where pronamespace = 'public'::regnamespace
  )")
if [[ "$target_empty" != "t" ]]; then
  echo "Il ripristino integrale richiede un database vuoto." >&2
  exit 2
fi
"$PG_RESTORE_BIN" --dbname="$RESTORE_DATABASE_URL" --single-transaction --exit-on-error "$archive"
RESTORE_GARDENS_TABLE="$($PSQL_BIN "$RESTORE_DATABASE_URL" -Atc "select to_regclass('public.gardens') is not null")"
if [[ "$RESTORE_GARDENS_TABLE" != "t" ]]; then
  echo "Restore non valido: public.gardens assente." >&2
  exit 4
fi
echo "Restore staging completato e verificato dal codice di uscita di pg_restore."
