"""Prepara una nuova installazione locale a partire dalla baseline verificata."""
import argparse
import hashlib
from pathlib import Path
import re
import shutil
import tempfile

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / "supabase" / "migrations"
CHECKPOINT = "20261211124000"
BASELINE_HASH = "74bdd73953927725e0ab5425f4fea0b5eb844cee94037fdd2e95fe378c955305"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline", type=Path, help="File SQL privato della baseline")
    parser.add_argument("workdir", type=Path, help="Nuova directory esterna al checkout")
    parser.add_argument("--config", type=Path, default=ROOT / "supabase/config.toml",
                        help="Configurazione Supabase locale, inclusa la scelta delle porte")
    parser.add_argument("--project-id", required=True, help="Nome distinto del progetto Docker locale")
    args = parser.parse_args()
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,62}", args.project_id):
        parser.error("project-id deve contenere solo lettere minuscole, numeri e trattini")
    target = args.workdir.resolve()
    if target.exists() or target.is_relative_to(ROOT):
        parser.error("Indicare una directory nuova fuori dal repository")
    data = args.baseline.read_bytes()
    if hashlib.sha256(data).hexdigest() != BASELINE_HASH:
        parser.error("La baseline non corrisponde al checkpoint verificato")
    config, changes = re.subn(r'^project_id = "[^"]*"$', f'project_id = "{args.project_id}"',
                              args.config.read_text(), flags=re.MULTILINE)
    if changes != 1:
        parser.error("project_id mancante o ambiguo nel file di configurazione")

    # Il registro documenti richiede Storage anche sui nuovi stack locali.
    config = re.sub(r"(?m)^(\[storage\]\s*\n(?:#[^\n]*\n)*)enabled = false$", r"\1enabled = true", config)

    with tempfile.TemporaryDirectory(dir=target.parent) as temp:
        project = Path(temp) / "project"
        migrations = project / "supabase/migrations"
        migrations.mkdir(parents=True)
        (project / "supabase/config.toml").write_text(config)
        baseline = migrations / f"{CHECKPOINT}_platform_baseline.sql"
        baseline.touch(mode=0o600)
        baseline.write_bytes(data)
        shutil.copyfile(MIGRATIONS / "20260105070000_seed_crop_archetypes.sql",
                        migrations / "20261211124001_crop_catalog.sql")
        for path in sorted(MIGRATIONS.glob("[0-9]*.sql")):
            if path.name[:14] > CHECKPOINT:
                if any(migrations.glob(path.name[:14] + "_*.sql")):
                    parser.error(f"Versione duplicata: {path.name[:14]}")
                shutil.copyfile(path, migrations / path.name)
        for directory in ("functions", "templates"):
            shutil.copytree(ROOT / "supabase" / directory, project / "supabase" / directory)
        project.chmod(0o700)
        project.rename(target)
    print(f"Progetto locale preparato in {target}")


if __name__ == "__main__":
    main()
