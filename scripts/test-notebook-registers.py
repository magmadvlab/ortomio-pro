"""Run from the checkout with PostgreSQL tools on PATH and a private TMPDIR."""
import os
import shlex
import subprocess
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GARDEN = "00000000-0000-4000-8000-000000000001"
ENV = {"PATH": os.environ["PATH"], "LC_ALL": "C"}


def test_cluster(directory):
    data = directory / "data"
    socket = directory / "socket"
    socket.mkdir(mode=0o700)
    port = "54981"
    subprocess.run(["initdb", "-D", data, "-U", "notebook_test", "-A", "trust", "--encoding=UTF8"], env=ENV, check=True, stdout=subprocess.DEVNULL)
    ctl = ["pg_ctl", "-D", data]
    options = "-c listen_addresses='' -k " + shlex.quote(str(socket)) + " -p " + port
    subprocess.run([*ctl, "-l", directory / "postgres.log", "-o", options, "-w", "start"], env=ENV, check=True)
    psql = ["psql", "-XAtq", "-v", "ON_ERROR_STOP=1", "-U", "notebook_test", "-h", str(socket), "-p", port, "-d", "postgres"]

    def query(statement):
        return subprocess.check_output([*psql, "-c", statement], env=ENV, text=True).strip()

    try:
        if query("select current_setting('data_directory') where inet_server_addr() is null") != str(data):
            raise RuntimeError("Unexpected database")
        files = [ROOT / "supabase/tests/fixtures" / name for name in ("notebook_shared.sql", "notebook_stock_base.sql", "notebook_planning_base.sql", "notebook_dispatch_base.sql")]
        files += [ROOT / "supabase/migrations" / name for name in (
            "20261209243000_notebook_production_receipts.sql", "20261209244000_notebook_crop_plan_imports.sql",
            "20261209251000_notebook_settings.sql")]

        # Stock management and later changes require the full execution and inventory schema.
        # Test that chain separately on a restored Supabase database.
        files += sorted(p for p in (ROOT / "supabase/migrations").glob("20261211*.sql")
                        if "20261211103000" <= p.name[:14] < "20261211233000")
        files += sorted((ROOT / "supabase/tests").glob("notebook_*.sql"))
        subprocess.run([*psql, '-f', ROOT / '__tests__/precision-hub/farmRegistry.sql'], env=ENV, check=True)
        print('PASS farmRegistry.sql', flush=True)
        for path in files:
            # Apply migration DDL atomically, including explicit table locks.
            subprocess.run([*psql, "--single-transaction", "-f", path] if path.parent.name != "tests" else [*psql, "-f", path], env=ENV, check=True)
            print("PASS", path.name, flush=True)

        def save(number):
            return f"""select public.save_notebook_cadastre('{GARDEN}',jsonb_build_object('id',gen_random_uuid(),'municipality','Roma',
                'sheet','1','number','{number}','area',2,'allocations',jsonb_build_array(jsonb_build_object('cycleId','{GARDEN}','area',1.5))),0);"""

        session = f"set role authenticated; set request.jwt.claim.sub='{GARDEN}';"
        # Wait until A is holding the garden row, then submit B from a separate session.
        proc = subprocess.Popen([*psql, "-c", "set application_name='qdc_writer_a';begin;" + session + save(1) + "select pg_sleep(2);commit;"],env=ENV, stdout=subprocess.DEVNULL)
        try:
            for _ in range(120):
                if query("select exists(select from pg_stat_activity where application_name='qdc_writer_a' and wait_event='PgSleep')") == "t":
                    break
                time.sleep(0.025)
            else:
                raise RuntimeError("Writer A did not acquire the database lock")
            other = subprocess.run([*psql, "-c", session + save(2)],env=ENV, capture_output=True,text=True)
            assert other.returncode and "cycle_area_exceeded" in other.stderr, other.stderr
        finally:
            assert proc.wait(timeout=10) == 0
        assert query("select count(*)=1 and sum(area)=1.5 from public.notebook_cadastral_assignments") == "t"
        print("PASS concurrent surface allocation", flush=True)

        # Restore into a different database on this same private socket.
        query(session + f"select public.save_notebook_cadastral_rotation('{GARDEN}',gen_random_uuid(),2027::smallint,'',false,'{{}}',jsonb_build_array(jsonb_build_object('parcelId',id,'cycleId','{GARDEN}')),0) from public.notebook_cadastral_parcels limit 1")
        connection = ["-U", "notebook_test", "-h", str(socket), "-p", port]
        backup = directory / "registers.dump"
        subprocess.run(["pg_dump", *connection, "-Fc", "-f", backup, "postgres"], env=ENV, check=True)
        subprocess.run(["createdb", *connection, "restored"], env=ENV, check=True)
        subprocess.run(["pg_restore", *connection, "--exit-on-error", "--single-transaction", "-d", "restored", backup], env=ENV, check=True)
        contents = f"select public.notebook_register_report('{GARDEN}',null,null)::text"
        before = query(contents)
        restored = subprocess.check_output([*psql[:-1], "restored", "-c", contents],env=ENV,text=True).strip()
        assert "Rotazioni catastali" in before and before == restored
        print("PASS backup and restore, canonical records and rotation history")
    finally:
        subprocess.run([*ctl, "-m", "fast", "-w", "stop"], env=ENV, check=True)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="qdc-") as tmp:
        test_cluster(Path(tmp).resolve())
