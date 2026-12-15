"""Offline fixture tests; these do not claim to start the official Host."""
import copy
import importlib.util
import io
import json
import os
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import runtime

spec = importlib.util.spec_from_file_location("first_reply", runtime.ROOT / "examples/first_reply.py")
reply = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reply)


class InstallerTests(unittest.TestCase):
    def setUp(self):
        (runtime.ROOT / ".work").mkdir(exist_ok=True)
        self.temporary = tempfile.TemporaryDirectory(dir=runtime.ROOT / ".work")
        self.root = Path(self.temporary.name)
        self.state = self.root / "state"

    def tearDown(self):
        self.temporary.cleanup()

    def fixture(self, bad_inventory=False, zip_path=None, tar_path=None, index_commit=None):
        lock = copy.deepcopy(runtime.load_lock())
        name = "cindy-host-unversioned-linux-x64-global"
        release = {"platform": "linux", "arch": "x64", "region": "global", "version": "1.0.0"}
        files = {"cindy-host": b"#!/bin/sh\nexit 0\n", "release.json": json.dumps(release).encode()}
        import hashlib
        inventory = {p: hashlib.sha256(data).hexdigest() for p, data in files.items()}
        if bad_inventory:
            inventory["cindy-host"] = "0" * 64
        files["SHA256SUMS.json"] = json.dumps(inventory).encode()
        tar_bytes = io.BytesIO()
        with tarfile.open(fileobj=tar_bytes, mode="w:gz") as archive:
            for p, data in files.items():
                item = tarfile.TarInfo(tar_path if tar_path and p == "cindy-host" else name + "/" + p)
                item.mode = 0o755 if p == "cindy-host" else 0o644
                item.size = len(data)
                archive.addfile(item, io.BytesIO(data))
        entry = {"region": "global", "version": "1.0.0", "file": name + ".tar.gz",
                 "sha256": hashlib.sha256(tar_bytes.getvalue()).hexdigest(),
                 "inventorySha256": hashlib.sha256(files["SHA256SUMS.json"]).hexdigest()}
        index = {"commit": index_commit or lock["commit"], "target": "linux-x64", "archives": [entry]}
        file = self.root / "fixture.zip"
        with zipfile.ZipFile(file, "w") as archive:
            archive.writestr("host-package-index.json", json.dumps(index))
            archive.writestr(entry["file"], tar_bytes.getvalue())
            if zip_path:
                archive.writestr(zip_path, "escape")
        lock["artifactSha256"] = runtime.digest(file)
        return file, lock

    def test_verified_install_and_isolated_configuration(self):
        artifact, lock = self.fixture()
        receipt = runtime.install(artifact, lock, self.state)
        config = runtime.configure(self.state)
        self.assertTrue((Path(receipt["release"]) / "cindy-host").is_file())
        self.assertEqual(config["profile"], str(self.state / "profile"))
        self.assertEqual((self.state / "profile").stat().st_mode & 0o777, 0o700)
        self.assertEqual((self.state / "installation.json").stat().st_mode & 0o777, 0o600)
        with self.assertRaisesRegex(ValueError, "overwrite"):
            runtime.install(artifact, lock, self.state)

    def test_wrong_outer_digest_rejected_before_state_created(self):
        artifact, lock = self.fixture()
        lock["artifactSha256"] = "0" * 64
        with self.assertRaisesRegex(ValueError, "ZIP SHA-256"):
            runtime.install(artifact, lock, self.state)
        self.assertFalse(self.state.exists())

    def test_wrong_source_commit_rejected(self):
        artifact, lock = self.fixture(index_commit="0" * 40)
        with self.assertRaisesRegex(ValueError, "pinned source"):
            runtime.install(artifact, lock, self.state)
        self.assertFalse((self.state / "installation.json").exists())

    def test_modified_file_rejected(self):
        artifact, lock = self.fixture(bad_inventory=True)
        with self.assertRaisesRegex(ValueError, "file SHA-256"):
            runtime.install(artifact, lock, self.state)
        self.assertFalse((self.state / "installation.json").exists())

    def test_archive_paths_cannot_escape(self):
        for kind in ("zip_path", "tar_path"):
            with self.subTest(kind=kind):
                artifact, lock = self.fixture(**{kind: "../../escaped"})
                with self.assertRaisesRegex(ValueError, "Unsafe archive path"):
                    runtime.install(artifact, lock, self.state)
                self.assertFalse((self.root.parent / "escaped").exists())

    def test_profile_and_region_cannot_inherit_desktop_settings(self):
        with patch.dict(os.environ, {"CINDY_HOST_DATA_DIR": "/other/profile", "CINDY_HOST_REGION": "cn",
                                    "CINDY_HOST_OWNER": "other", "XDT_OFFICIAL_SHARED_PROFILE": "1"}):
            env = runtime.host_env(self.state)
        self.assertEqual(env["CINDY_HOST_DATA_DIR"], str(self.state / "profile"))
        self.assertEqual(env["CINDY_HOST_REGION"], "global")
        self.assertNotIn("CINDY_HOST_OWNER", env)
        self.assertNotIn("XDT_OFFICIAL_SHARED_PROFILE", env)

    def test_unsupported_platform_never_launches(self):
        with patch("runtime.platform.system", return_value="Darwin"), patch("runtime.subprocess.call") as call:
            with self.assertRaisesRegex(ValueError, "Linux x64"):
                runtime.launch("serve", runtime.load_lock(), self.state)
            call.assert_not_called()

    def test_launcher_uses_verified_install_and_owned_profile(self):
        artifact, lock = self.fixture()
        runtime.install(artifact, lock, self.state)
        with patch("runtime.platform.system", return_value="Linux"), \
                patch("runtime.platform.machine", return_value="x86_64"), \
                patch("runtime.os.geteuid", return_value=1000), \
                patch("runtime.subprocess.call", return_value=0) as call:
            self.assertEqual(runtime.launch("status", lock, self.state), 0)
        self.assertEqual(call.call_args.args[0][1:], ["status", "--json"])
        self.assertEqual(call.call_args.kwargs["env"]["CINDY_HOST_DATA_DIR"], str(self.state / "profile"))


class ReplyTests(unittest.TestCase):
    def stream(self, events, end=True):
        class Stream(list):
            status = 200
        rows = []
        for e in events:
            rows.extend([b"event: message\n", ("data: " + json.dumps(e) + "\n").encode(), b"\n"])
        if end:
            rows.extend([b"event: end\n", b"data: {}\n", b"\n"])
        return Stream(rows)

    def event(self, kind, data=None):
        return {"type": kind, "sessionId": "s", "inputClientId": "c", "clientId": "c", "data": data or {}}

    def test_upstream_client_requires_answer_done_and_end(self):
        events = [self.event("session"), self.event("text", {"isFinal": True, "text": "OK"}), self.event("done")]
        self.assertEqual(reply.read_reply(self.stream(events), "s", "c"), "OK")
        with self.assertRaises(reply.Unverified):
            reply.read_reply(self.stream(events, end=False), "s", "c")
        with self.assertRaises(reply.Unverified):
            reply.read_reply(self.stream(events[:-1]), "s", "c")

    def test_upstream_client_rejects_record_only_and_error(self):
        recorded = self.event("input_receipt")
        recorded["status"] = "recorded"
        with self.assertRaises(reply.Unverified):
            reply.read_reply(self.stream([recorded]), "s", "c")
        with self.assertRaises(reply.TaskFailed):
            reply.read_reply(self.stream([self.event("error", {"isTerminal": True})]), "s", "c")


if __name__ == "__main__":
    unittest.main(verbosity=2)
