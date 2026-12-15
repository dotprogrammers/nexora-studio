"""Contract and failure-path tests. No generated process, registry or network is required."""
import copy
import hashlib
import json
from pathlib import Path, PurePosixPath
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

import scaffold


HERE = Path(__file__).resolve().parent
SAMPLE = HERE.parents[1] / "web/public/examples/fieldwork-blueprint.json"
DIGEST = "678153751a45d16ba19ae59d112ff41f143b0afc320d8d31e76797936e57d503"
BASE = {"schema": "studio.project/v1", "targets": ["linux"], "services": [
    {"id": "backend", "stack": "node", "dependsOn": ["data"]}, {"id": "data", "stack": "python"}]}


def digest(data):
    return hashlib.sha256(data).hexdigest()


class ArchiveContract(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.source = self.root / "spec.json"
        self.output = self.root / "out.zip"
        self.source.write_text(json.dumps(BASE), encoding="utf-8")

    def cli(self, source=None, output=None, code=0):
        proc = subprocess.run([sys.executable, "-B", str(HERE / "scaffold.py"),
                               "--input", str(source or self.source), "--output", str(output or self.output)],
                              capture_output=True, timeout=15)
        self.assertEqual(proc.returncode, code, proc.stderr)
        self.assertEqual(proc.stdout, b"")
        self.assertNotIn(str(self.root).encode(), proc.stderr)
        return proc

    def test_fieldwork_digest_order_and_expected_modes(self):
        self.cli(SAMPLE)
        with ZipFile(self.output) as arch:
            raw = arch.read("blueprint.json")
            manifest = json.loads(arch.read("manifest.json"))
            self.assertEqual(digest(raw), DIGEST)
            self.assertEqual(manifest["digest"], DIGEST)
            self.assertEqual(json.loads(raw), json.loads(SAMPLE.read_bytes()))
            self.assertEqual([s["id"] for s in manifest["services"]], [
                "identity", "observations", "media", "synchronization", "field-gateway", "reporting"])
            self.assertEqual([s["mode"] for s in manifest["services"]], ["starter"] * 5 + ["design-only"])
            self.assertIn("services/reporting/README.md", arch.namelist())
            self.assertNotIn("services/reporting/Main.java", arch.namelist())
            self.assertEqual(json.loads(arch.read("events.json"))["edges"], json.loads(raw)["events"])
            self.assertNotIn("reporting", json.loads(arch.read("compose.json"))["services"])

    def test_byte_reproducibility_and_default_normalization(self):
        self.cli()
        other = self.root / "again.zip"
        alternate = {"services": [{"stack": s["stack"], "id": s["id"], "protocol": "http", "store": "none",
                                   "dependsOn": s.get("dependsOn", [])} for s in BASE["services"]],
                     "events": [], "targets": ["linux"], "schema": BASE["schema"]}
        self.source.write_text(json.dumps(alternate, indent=4), encoding="utf-8")
        self.cli(output=other)
        self.assertEqual(self.output.read_bytes(), other.read_bytes())
        with ZipFile(other) as z:
            spec = json.loads(z.read("blueprint.json"))
            self.assertEqual(list(spec), ["schema", "targets", "services", "events"])
            self.assertEqual(list(spec["services"][1]), ["id", "stack", "dependsOn", "store", "protocol"])
            self.assertEqual(spec["services"][1]["dependsOn"], [])
            self.assertEqual(scaffold.waves(spec), [["data"], ["backend"]])

    def test_eight_http_templates_zip_paths_openapi_and_integrity(self):
        self.cli(HERE / "examples/all-stacks.json")
        with ZipFile(self.output) as z:
            self.assertIsNone(z.testzip())
            self.assertEqual(z.namelist(), sorted(set(z.namelist())))
            manifest = json.loads(z.read("manifest.json"))
            self.assertEqual(manifest["schema"], "studio.starter/v1")
            self.assertEqual(set(manifest["files"]), set(z.namelist()) - {"manifest.json"})
            self.assertEqual({s["stack"] for s in manifest["services"]}, set(scaffold.STACKS))
            for info in z.infolist():
                path = info.filename
                self.assertFalse(PurePosixPath(path).is_absolute())
                self.assertNotIn("..", PurePosixPath(path).parts)
                self.assertNotIn("\\", path)
                self.assertEqual(info.date_time, (1980, 1, 1, 0, 0, 0))
                self.assertEqual(info.external_attr >> 16, 0o100644)
                self.assertNotIn(b"@@", z.read(path))
                if path != "manifest.json":
                    self.assertEqual(digest(z.read(path)), manifest["files"][path])
                if path.endswith(".py"):
                    compile(z.read(path), path, "exec")
            compose = json.loads(z.read("compose.json"))["services"]
            self.assertEqual(len(compose), 8)
            self.assertEqual(set(compose["dashboard"]["depends_on"]), {"records", "policy"})
            for record in manifest["services"]:
                name = record["id"]
                prefix = "services/" + name + "/"
                self.assertEqual(record["mode"], "starter")
                self.assertEqual(set(record), {"id", "stack", "mode"})
                for filename in scaffold.STACKS[record["stack"]][1] + ("README.md", "Dockerfile",
                                                                     "check_http.py", ".env.example"):
                    self.assertTrue(z.read(prefix + filename))
                self.assertTrue(compose[name]["ports"][0].startswith("127.0.0.1:"))
                api = json.loads(z.read(prefix + "openapi.json"))
                self.assertEqual(api["openapi"], "3.0.3")
                self.assertEqual(set(api["paths"]), {"/health", "/ready", "/work-items", "/work-items/{id}", "/estimates"})
                self.assertEqual(api["components"]["schemas"]["Status"]["properties"]["service"]["enum"], [name])
                self.assertIn("415", api["paths"]["/estimates"]["post"]["responses"])

    def test_generator_never_spawns_or_opens_sockets(self):
        with patch("subprocess.Popen", side_effect=AssertionError()), patch("socket.socket", side_effect=AssertionError()):
            self.assertEqual(scaffold.main(["--input", str(self.source), "--output", str(self.output)]), 0)

    def test_design_only_dependencies_protocols_and_custom_targets(self):
        data = copy.deepcopy(BASE)
        data["services"][1]["stack"] = "custom-stack"
        data["services"].extend([{"id": "rpc", "stack": "go", "protocol": "grpc"},
                                 {"id": "worker", "stack": "java", "protocol": "worker"}])
        for case in [data, dict(BASE, targets=["custom-os"]), dict(BASE, targets=["ios", "android", "web"])]:
            files = scaffold.make_files(scaffold.normalize(case))
            self.assertTrue(all(s["mode"] == "design-only" for s in json.loads(files["manifest.json"])["services"]))
            self.assertNotIn("local.py", files)
            self.assertNotIn("compose.json", files)
            self.assertTrue(all(p.endswith("README.md") for p in files if p.startswith("services/")))

    def test_custom_store_and_mixed_targets_are_design_notes(self):
        data = copy.deepcopy(BASE)
        data["targets"].extend(["custom-os", "kubernetes"])
        data["services"][0]["store"] = "unlisted-store"
        files = scaffold.make_files(scaffold.normalize(data))
        self.assertIn(b"unlisted-store", files["services/backend/README.md"])
        self.assertNotIn(b"unlisted-store", files["services/backend/Dockerfile"])
        self.assertNotIn(b"unlisted-store", files["local.py"])
        self.assertIn(b"custom-os", files["README.md"])

    def test_events_do_not_change_start_order_and_cycles_are_flagged(self):
        data = dict(BASE, events=[{"from": "backend", "to": "data", "topic": "work-added"},
                                  {"from": "data", "to": "backend", "topic": "work-stored"}])
        spec = scaffold.normalize(data)
        self.assertEqual(scaffold.waves(spec), [["data"], ["backend"]])
        contracts = json.loads(scaffold.make_files(spec)["events.json"])
        self.assertTrue(contracts["cycleReviewRequired"])
        self.assertIsNone(contracts["transport"])
        self.assertEqual(contracts["edges"], data["events"])

    def test_rejects_dangerous_or_reserved_identifiers_and_types(self):
        for key in ("id", "stack", "store"):
            for bad in ["../x", "a/b", "a\\b", "-option", "a;echo", "a\n", "a.b", "${bad}", "a" * 41,
                        "ä", "some name", "", 1, False, {}, None, []]:
                with self.subTest(key=key, value=bad), self.assertRaises(scaffold.Invalid):
                    scaffold.normalize(dict(BASE, services=[{"stack": "node", "id": "sample", key: bad}]))
        for name in ["con", "prn", "nul", "aux"] + [p + str(n) for p in ("com", "lpt") for n in range(1, 10)]:
            with self.subTest(name=name), self.assertRaises(scaffold.Invalid):
                scaffold.normalize(dict(BASE, services=[{"stack": "node", "id": name}]))

    def test_rejects_unknown_fields_bad_collections_and_limits(self):
        for field, bad_values in {
            "schema": [None, "studio.project/v2", []],
            "targets": [None, "linux", [], {}, ["linux", "linux"], ["os%d" % i for i in range(13)]],
            "services": [None, {}, [], ["php"], [{"id": "x"}], [{"id": "x", "stack": "php", "exec": "ignored"}],
                         [{"id": "x%d" % i, "stack": "php"} for i in range(41)]],
            "events": [None, {}, False, ["event"], [{"from": "x", "topic": "topic"}], [{}] * 101],
            "extra": ["ignored"],
        }.items():
            for value in bad_values:
                with self.subTest(field=field), self.assertRaises(scaffold.Invalid):
                    scaffold.normalize(dict(BASE, **{field: value}))

    def test_rejects_invalid_service_graphs(self):
        for changes in [{"id": "backend"}, {"dependsOn": ["data"]}, {"dependsOn": ["backend"]},
                        {"dependsOn": ["missing"]}, {"dependsOn": ["backend", "backend"]},
                        {"dependsOn": {}}, {"dependsOn": None}, {"protocol": "shell"}]:
            data = copy.deepcopy(BASE)
            data["services"][1].update(changes)
            with self.subTest(changes=changes), self.assertRaises(scaffold.Invalid):
                scaffold.normalize(data)

    def test_rejects_invalid_event_edges(self):
        edge = {"from": "backend", "to": "data", "topic": "work"}
        for edges in [[edge, edge], [dict(edge, to="backend")], [dict(edge, to="missing")],
                      [dict(edge, topic="shell;")], [dict(edge, topic=2)], [dict(edge, extra="bad")]]:
            with self.subTest(edges=edges), self.assertRaises(scaffold.Invalid):
                scaffold.normalize(dict(BASE, events=edges))

    def test_maximum_shape(self):
        ids = ["s%d" % i for i in range(40)]
        value = dict(BASE, targets=["os%d" % i for i in range(11)] + ["linux"],
                     services=[{"stack": "node", "id": name, "dependsOn": ids[:i]} for i, name in enumerate(ids)],
                     events=[{"from": "s0", "to": "s39", "topic": "topic%d" % i} for i in range(100)])
        self.source.write_text(json.dumps(value))
        self.cli()
        with ZipFile(self.output) as z:
            self.assertEqual(len(json.loads(z.read("manifest.json"))["services"]), 40)
            self.assertEqual(len(json.loads(z.read("events.json"))["edges"]), 100)

    def test_bad_json_and_oversize_do_not_create_archive_or_echo_input(self):
        for bad in [b"not-a-project-private-test", b'[1]', b'{"schema":"x","schema":"y"}', b'{"n":NaN}',
                    b'{"n":1.0}', b"\xff", b"[" * 1500, self.source.read_bytes() + b" " * 65536]:
            self.source.write_bytes(bad)
            proc = self.cli(code=2)
            self.assertFalse(self.output.exists())
            self.assertNotIn(b"private-test", proc.stderr)
            self.assertNotIn(b"Traceback", proc.stderr)

    def test_no_overwrite_or_following_symlinks(self):
        self.output.write_bytes(b"existing")
        self.cli(code=2)
        self.assertEqual(self.output.read_bytes(), b"existing")
        self.output.unlink()
        try:
            self.output.symlink_to(self.root / "no-file")
        except OSError:
            self.skipTest("symlinks unavailable")
        self.cli(code=2)
        self.assertFalse((self.root / "no-file").exists())
        self.output.unlink()
        link = self.root / "input-link"
        link.symlink_to(self.source)
        self.cli(source=link, code=2)
        self.assertFalse(self.output.exists())

    def test_integrity_failure_removes_partial_output(self):
        with patch.object(ZipFile, "read", return_value=b"corrupted"), self.assertRaises(scaffold.Invalid):
            scaffold.write_archive({"README.md": b"expected"}, self.output)
        self.assertFalse(self.output.exists())


if __name__ == "__main__":
    unittest.main()
