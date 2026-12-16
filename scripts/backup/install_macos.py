"""Install a per-user launchd agent. Run once from the reviewed checkout."""
import json
import os
from pathlib import Path
import plistlib
import re
import secrets
import shutil
import subprocess as sp
import sys

LABEL = "it.ortomio.periodic-backup"
ROOT = Path.home() / "Library/Application Support/OrtoMio/Periodic"
AGENT = Path.home() / "Library/LaunchAgents" / (LABEL + ".plist")


def install(ref, volume, uuid, dest, temp):
    if not re.fullmatch("[a-z0-9]{20}", ref):
        raise ValueError("Invalid project reference")
    info = plistlib.loads(sp.check_output(["/usr/sbin/diskutil", "info", "-plist", volume]))
    if (info.get("VolumeUUID") != uuid or info.get("MountPoint") != volume
            or not os.access(volume, os.W_OK)
            or not all(Path(p).resolve().is_relative_to(volume) for p in (dest, temp))):
        raise ValueError("Check mount point, UUID and output paths")
    if ROOT.exists() or AGENT.exists():
        raise FileExistsError("An installation already exists. Keep its key.")
    os.umask(0o077)
    ROOT.mkdir(mode=0o700, parents=True)
    (ROOT / "archive.key").write_text(secrets.token_hex(40) + "\n")
    (ROOT / "config.json").write_text(json.dumps(dict(ref=ref, volume=volume, uuid=uuid,
                                                       dest=dest, temp=temp)))
    script = ROOT / "periodic.py"
    shutil.copyfile(Path(__file__).with_name("periodic.py"), script)
    AGENT.parent.mkdir(parents=True, exist_ok=True)
    with AGENT.open("xb") as f:
        plistlib.dump({
            "Label": LABEL, "ProgramArguments": [sys.executable, "-I", "-B", str(script)],
            "WorkingDirectory": str(ROOT), "RunAtLoad": True,
            "StartCalendarInterval": {"Hour": 3, "Minute": 15},
            "StartInterval": 3600, "ProcessType": "Background",
            "EnvironmentVariables": {
                "PATH": "/Library/PostgreSQL/18/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin",
                "HOME": str(Path.home()), "GNUPGHOME": str(ROOT / "gnupg")
            }
        }, f)
    (ROOT / "gnupg").mkdir(mode=0o700)
    sp.run(["launchctl", "bootstrap", "gui/" + str(os.getuid()), str(AGENT)], check=True)


if __name__ == "__main__":
    install(*sys.argv[1:])
