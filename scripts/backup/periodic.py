"""Local macOS agent for encrypted Supabase backups. Never print data or credentials."""
import datetime as dt
import fcntl
import hashlib
import http.client
import json
import os
from pathlib import Path
import plistlib
import re
import shlex
import shutil
import signal
import subprocess as sp
import sys
import tempfile
from urllib.parse import quote

HOME = Path.home() / "Library/Application Support/OrtoMio/Periodic"
SCHEMAS = ["public", "private", "auth", "storage", "supabase_migrations"]
GPG = ["gpg", "--no-options", "--batch", "--no-symkey-cache", "--pinentry-mode", "loopback"]


def require(condition, reason):
    if not condition:
        raise RuntimeError(reason)


def run(args, **kw):
    return sp.check_output(args, stderr=sp.DEVNULL, timeout=600, **kw)


def target(config):
    volume = Path(config["volume"])
    info = plistlib.loads(run(["/usr/sbin/diskutil", "info", "-plist", str(volume)]))
    require(info.get("VolumeUUID") == config["uuid"] and info.get("MountPoint") == str(volume)
            and os.access(volume, os.W_OK), "volume")
    dest = Path(config["dest"])
    require(dest.is_absolute() and dest.resolve().is_relative_to(volume), "destination")
    dest.mkdir(parents=True, exist_ok=True)
    require(dest.stat().st_dev == volume.stat().st_dev, "device")
    return dest


def session(ref):
    require(re.fullmatch("[a-z0-9]{20}", ref), "project")
    # Use the CLI's short-lived login. Parse the connection settings in memory,
    # never execute the generated shell script or save its output.
    dry = run(["supabase", "db", "dump", "--linked", "--project-ref", ref,
               "--dry-run", "--schema", ",".join(SCHEMAS)]).decode()
    pg = {name: shlex.split(value)[0] for name, value in
          re.findall(r"^export (PG(?:USER|HOST|PORT|DATABASE|PASSWORD))=(.+)$", dry, re.M)}
    require(len(pg) == 5 and (ref in pg["PGUSER"] or ref in pg["PGHOST"])
            and pg["PGHOST"].endswith((".supabase.com", ".supabase.co")), "connection")
    return {
        **os.environ, **pg, "PGSSLMODE": "require", "PGCONNECT_TIMEOUT": "15",
        "PGAPPNAME": "OrtoMio-backup"}


def inventory(env):
    sql = """begin read only; set local role postgres;
        select json_build_array(bucket_id,name,version,metadata->>'size',updated_at)
        from storage.objects order by bucket_id,name; commit;"""
    rows = run(["psql", "-XAtqw", "-v", "ON_ERROR_STOP=1", "-c", sql], env=env)
    return [json.loads(row) for row in rows.splitlines()]


def storage_key(ref):
    keys = json.loads(run(["supabase", "projects", "api-keys", "--project-ref", ref, "-o", "json"]))
    return next(k["api_key"] for k in keys if k["name"] == "service_role")


def read_object(ref, key, entry):
    bucket, name, _, size, _ = entry
    require(all(v not in ("", ".", "..") for v in [bucket, *name.split("/")]), "path")
    path = "/storage/v1/object/authenticated/" + quote(bucket, safe="") + "/" + quote(name)
    conn = http.client.HTTPSConnection(ref + ".supabase.co", timeout=90)
    try:
        conn.request("GET", path, headers={"apikey": key, "Authorization": "Bearer " + key})
        response = conn.getresponse()
        require(response.status == 200, "storage")
        data = response.read()
        require(size is not None and len(data) == int(size), "size")
        return data
    finally:
        conn.close()


def crypt(data, decrypt=False):
    key = HOME / "archive.key"
    require(key.stat().st_mode & 0o077 == 0 and not key.is_symlink(), "key")
    args = GPG + ["--passphrase-file", str(key), "--output", "-"]
    args += ["--decrypt"] if decrypt else ["--cipher-algo", "AES256", "--symmetric"]
    return run(args, input=data)


def seal(path, raw):
    with path.open("xb") as file:
        file.write(crypt(raw))
        file.flush()
        os.fsync(file.fileno())
    saved = path.read_bytes()
    require(crypt(saved, True) == raw, "verify")
    return hashlib.sha256(saved).hexdigest()


def capture(stage, ref):
    env = session(ref)
    files = inventory(env)
    args = ["pg_dump", "--no-password", "--role=postgres", "--lock-wait-timeout=5s",
            "--format=custom", "--no-publications", "--no-subscriptions"]
    raw = run(args + ["--schema=" + name for name in SCHEMAS], env=env)
    toc = run(["pg_restore", "--list"], input=raw)
    for table in (b"public treatment_register", b"public notebook_history", b"public notebook_documents",
                  b"auth users", b"storage objects", b"supabase_migrations schema_migrations"):
        require(b"TABLE DATA " + table + b" " in toc, "missing_table")
    run(["pg_restore", "--file=/dev/null"], input=raw)
    hashes = {"database.dump.gpg": seal(stage / "database.dump.gpg", raw)}
    del raw
    if files:
        key = storage_key(ref)
        for index, entry in enumerate(files):
            filename = f"object-{index:08d}.gpg"
            data = read_object(ref, key, entry)
            hashes[filename] = seal(stage / filename, data)
    # The original login may expire during the dump. Reconnect for the
    # closing inventory instead of reusing its short-lived credentials.
    require(inventory(session(ref)) == files, "storage_changed")
    hashes["objects.json.gpg"] = seal(stage / "objects.json.gpg", json.dumps(files).encode())
    summary = {"schemas": SCHEMAS, "tables": toc.count(b" TABLE DATA "), "objects": len(files),
               "sha256": hashes, "completed": dt.datetime.now(dt.timezone.utc).isoformat()}
    (stage / "manifest.json").write_text(json.dumps(summary, indent=2))
    return summary


def due(now, previous):
    scheduled = now.replace(hour=3, minute=15, second=0, microsecond=0)
    if now < scheduled:
        scheduled -= dt.timedelta(days=1)
    return previous is None or previous < scheduled


def backup(config):
    dest = target(config)
    latest = HOME / "last-success.json"
    previous = None
    if latest.exists():
        last = json.loads(latest.read_text())
        if (dest / last["folder"] / "manifest.json").is_file():
            previous = dt.datetime.fromisoformat(last["completed"]).astimezone()
    if not due(dt.datetime.now().astimezone(), previous):
        return
    os.environ["TMPDIR"] = config["temp"]
    require(Path(config["temp"]).resolve().is_relative_to(Path(config["volume"])), "temp")
    Path(config["temp"]).mkdir(parents=True, exist_ok=True)
    stage = Path(tempfile.mkdtemp(prefix=".incomplete-", dir=dest))
    try:
        info = capture(stage, config["ref"])
        name = dt.datetime.now(dt.timezone.utc).strftime("OrtoMio-%Y%m%dT%H%M%SZ")
        require(target(config) == dest and not (dest / name).exists(), "destination")
        stage.rename(dest / name)
        tmp = HOME / "last-success.tmp"
        tmp.write_text(json.dumps({"folder": name, "completed": info["completed"],
                                   "tables": info["tables"], "objects": info["objects"]}))
        tmp.replace(latest)
    finally:
        if stage.exists():
            shutil.rmtree(stage)


if __name__ == "__main__":
    os.umask(0o077)
    os.chdir(HOME)
    with (HOME / "run.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        signal.alarm(3600)
        try:
            backup(json.loads((HOME / "config.json").read_text()))
            (HOME / "last-error.txt").unlink(missing_ok=True)
        except Exception as exc:
            code = str(exc) if isinstance(exc, RuntimeError) else type(exc).__name__
            if isinstance(exc, sp.CalledProcessError):
                code += " " + Path(exc.cmd[0]).name + " " + str(exc.returncode)
            (HOME / "last-error.txt").write_text(dt.datetime.now().isoformat() + " " + code)
            sys.exit(1)
