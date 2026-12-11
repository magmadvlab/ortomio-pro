"""Confronta i 79 script archiviati con una nuova installazione locale senza aziende."""
import argparse
import csv
import hashlib
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / "docs/reports/2026-12-11-migrazioni-storiche.csv"
ARCHIVE = ROOT / "supabase/migrations_archive/2026-12-11"
CATALOG = Path(__file__).with_name("historical-catalog.sql").read_text()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project_id")
    args = parser.parse_args()
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]+", args.project_id):
        parser.error("project_id Supabase non valido")
    command = ["docker", "exec", "-i", f"supabase_db_{args.project_id}", "psql",
               "-XAtq", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1",
               "-v", "VERBOSITY=verbose"]
    guard = """
        select not exists(select from auth.users) and not exists(select from public.gardens)
          and exists(select from supabase_migrations.schema_migrations
                     where version='20261211124000' and name='platform_baseline')
    """
    if subprocess.check_output(command, input=guard, text=True).strip() != "t":
        parser.error("Occorre una nuova installazione isolata senza account e aziende")
    with MANIFEST.open() as stream:
        manifest = {row["file"]: row["sha256"] for row in csv.DictReader(stream)}
    files = sorted(ARCHIVE.glob("*.sql"))
    if set(manifest) != {p.name for p in files}:
        parser.error("Archivio e inventario divergenti")

    result = csv.writer(sys.stdout, lineterminator="\n")
    result.writerow(["file", "sha256", "trial", "catalog_changes", "row_writes", "sqlstate", "detail"])
    for path in files:
        data = path.read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        if digest != manifest[path.name]:
            parser.error(f"Checksum inatteso per {path.name}")
        # I tre file con una transazione esplicita sono inclusi nella transazione di prova.
        migration = re.sub(r"^\s*(BEGIN|COMMIT);\s*$", "", data.decode(), flags=re.M | re.I)
        sql = f"""
            BEGIN;
            SET LOCAL statement_timeout='30s';
            CREATE TEMP VIEW current_objects AS {CATALOG};
            CREATE TEMP TABLE old_objects AS SELECT * FROM current_objects;
            {migration}
            ;
            WITH changed AS (
              (TABLE old_objects EXCEPT TABLE current_objects)
              UNION (TABLE current_objects EXCEPT TABLE old_objects)
            ), names AS (SELECT DISTINCT k, n FROM changed)
            SELECT 'RESULT|' || count(*) || '|' || (
              SELECT coalesce(sum(n_tup_ins+n_tup_upd+n_tup_del),0)
              FROM pg_stat_xact_user_tables WHERE schemaname='public'
            ) || '|' || coalesce(string_agg(k||' '||n, ', ' ORDER BY k,n),'') FROM names;
            ROLLBACK;
        """
        attempt = subprocess.run(command, input=sql, text=True, capture_output=True)
        if attempt.returncode:
            error = re.search(r"ERROR:\s+([A-Z0-9]{5}):\s*([^\n]+)", attempt.stderr)
            if not error:
                raise RuntimeError(f"Prova interrotta per {path.name}")
            result.writerow([path.name, digest, "errore", "", "", *error.groups()])
        else:
            report = re.search(r"^RESULT\|(\d+)\|(\d+)\|(.*)$", attempt.stdout, re.M)
            if not report:
                raise RuntimeError(f"Esito assente per {path.name}")
            changes, writes, objects = report.groups()
            result.writerow([path.name, digest, "eseguito", changes, writes, "", objects])


if __name__ == "__main__":
    main()
