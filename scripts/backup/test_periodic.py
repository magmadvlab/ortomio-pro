import datetime as dt
import json
from pathlib import Path
from unittest import TestCase, main
from unittest.mock import patch
import subprocess as sp
import tempfile

import periodic as job


class BackupChecks(TestCase):
    def test_schedule(self):
        day = dt.datetime(2026, 12, 16, 3, 15, tzinfo=dt.timezone.utc)
        self.assertTrue(job.due(day, None))
        self.assertFalse(job.due(day, day))
        self.assertTrue(job.due(day, day - dt.timedelta(days=1)))
        self.assertFalse(job.due(day + dt.timedelta(hours=23), day))
        self.assertTrue(job.due(day + dt.timedelta(hours=30), day))

    def test_wrong_volume(self):
        with patch.object(job, "run", return_value=job.plistlib.dumps({"VolumeUUID": "other"})):
            with self.assertRaisesRegex(RuntimeError, "volume"):
                job.target({"volume": "/Volumes/dr-test", "uuid": "correct"})

    def test_unstable_storage_does_not_publish(self):
        with tempfile.TemporaryDirectory() as path:
            with patch.object(job, "session", return_value={}), \
                 patch.object(job, "inventory", side_effect=[[], [["added"]]]), \
                 patch.object(job, "seal", return_value="checksum"), \
                 patch.object(job, "run", return_value=b"".join(
                     b"TABLE DATA " + name + b" " for name in
                     [b"public treatment_register", b"public notebook_history", b"public notebook_documents",
                      b"auth users", b"storage objects", b"supabase_migrations schema_migrations"])):
                with self.assertRaisesRegex(RuntimeError, "storage_changed"):
                    job.capture(Path(path), "example")
                self.assertFalse((Path(path)/"manifest.json").exists())

    def test_encrypted_copy_and_corruption(self):
        with tempfile.TemporaryDirectory() as path:
            tmp = Path(path)
            key = tmp / "archive.key"
            key.write_text(job.os.urandom(40).hex())
            key.chmod(0o600)
            with patch.object(job, "HOME", tmp):
                payload = json.dumps({"sample": 12}).encode()
                archive = tmp / "sample.gpg"
                job.seal(archive, payload)
                self.assertEqual(job.crypt(archive.read_bytes(), True), payload)
                with self.assertRaises(sp.CalledProcessError):
                    job.crypt(archive.read_bytes()[:-10], True)


if __name__ == "__main__":
    main()
