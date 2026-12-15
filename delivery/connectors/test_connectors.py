#!/usr/bin/env python3
"""Offline tests for the connector approval gate and Figma intake.

Run: python3 -m unittest discover -s delivery/connectors -v
Stdlib only. Synthetic fixtures use .example.invalid values; no network,
no real credentials, no live connector calls.
"""
import copy
import json
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import check as gate  # noqa: E402
import figma  # noqa: E402

REGISTRY = json.loads((HERE / "connectors.json").read_text(encoding="utf-8"))
AS_OF = datetime(2026, 12, 16, 12, 0, 0, tzinfo=timezone.utc)
PROJECT = "demo-project-1"
IDS = ["github", "figma", "apifox", "google-drive", "google-sheets", "gmail",
       "google-play", "app-store", "elevenlabs", "device-simulator"]


def fmt(dt):
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def approval_for(connector, action, project, scopes, issued=None, expires=None,
                 approver="Studio owner (synthetic)"):
    issued = issued or (AS_OF - timedelta(hours=1))
    expires = expires or (issued + timedelta(hours=12))
    return {
        "connector": connector,
        "capability": action,
        "project": project,
        "digest": gate.canonical_digest(connector, action, project, scopes),
        "issued_at": fmt(issued),
        "expires_at": fmt(expires),
        "approved_by": approver,
    }


def github_scopes(**overrides):
    doc = {"connector": "github",
           "scopes": ["repo:read", "repo:write", "issues:write"],
           "credentials": {"configured": True}}
    doc.update(overrides)
    return doc


def base_descriptor():
    return json.loads((HERE / "fixtures" / "figma-descriptor.json").read_text(encoding="utf-8"))


class RegistryTests(unittest.TestCase):
    def test_exact_ids_and_shape(self):
        self.assertEqual(list(REGISTRY["connectors"]), IDS)
        for cid, entry in REGISTRY["connectors"].items():
            self.assertEqual(entry["receipt_required"], True, cid)
            self.assertTrue(entry["label"] and entry["kind"], cid)
            self.assertTrue(entry["capabilities"], cid)
            self.assertTrue(entry["required_scopes"], cid)
            self.assertTrue(entry["credential_fields"], cid)
            for field in entry["credential_fields"]:
                self.assertRegex(field, r"^[a-z][a-z0-9_]*$")

    def test_digest_is_order_independent(self):
        a = gate.canonical_digest("github", "repo.read", PROJECT, ["b", "a"])
        b = gate.canonical_digest("github", "repo.read", PROJECT, ["a", "b", "a"])
        self.assertEqual(a, b)
        self.assertRegex(a, r"^[0-9a-f]{64}$")


class GateTests(unittest.TestCase):
    def run_gate(self, connector="github", action="repo.read", scope=None,
                 approval=None, as_of=AS_OF):
        scope = github_scopes() if scope is None else scope
        if approval is None:
            approval = approval_for(connector, action, PROJECT, scope.get("scopes", []))
        receipt, allowed = gate.evaluate(connector, action, PROJECT, scope,
                                         approval, as_of=as_of, registry=REGISTRY)
        return receipt, allowed

    def test_allow_happy_path(self):
        receipt, allowed = self.run_gate()
        self.assertTrue(allowed)
        self.assertEqual(receipt["decision"], "allow")
        self.assertEqual(receipt["reasons"], [])
        self.assertEqual(receipt["digest"],
                         gate.canonical_digest("github", "repo.read", PROJECT,
                                               ["repo:read", "repo:write", "issues:write"]))
        self.assertEqual(receipt["issued_at"], "2026-12-16T12:00:00Z")
        self.assertEqual(receipt["expires_at"], "2026-12-17T12:00:00Z")

    def test_unknown_connector_denied(self):
        receipt, allowed = self.run_gate(connector="gitlab")
        self.assertFalse(allowed)
        self.assertIn("unknown_connector", receipt["reasons"])

    def test_undeclared_capability_denied(self):
        receipt, allowed = self.run_gate(action="repo.delete")
        self.assertFalse(allowed)
        self.assertIn("undeclared_capability", receipt["reasons"])

    def test_scope_miss_denied_with_scope_name(self):
        scope = github_scopes(scopes=["repo:read"])
        receipt, allowed = self.run_gate(scope=scope)
        self.assertFalse(allowed)
        self.assertIn("scope_not_granted:repo:write", receipt["reasons"])
        self.assertIn("scope_not_granted:issues:write", receipt["reasons"])

    def test_expired_approval_denied(self):
        approval = approval_for("github", "repo.read", PROJECT, github_scopes()["scopes"],
                                issued=AS_OF - timedelta(days=2),
                                expires=AS_OF - timedelta(hours=1))
        receipt, allowed = self.run_gate(approval=approval)
        self.assertFalse(allowed)
        self.assertIn("approval_expired", receipt["reasons"])

    def test_digest_tamper_denied(self):
        approval = approval_for("github", "repo.read", PROJECT, github_scopes()["scopes"])
        approval["digest"] = "0" * 64
        receipt, allowed = self.run_gate(approval=approval)
        self.assertFalse(allowed)
        self.assertIn("approval_digest_mismatch", receipt["reasons"])

    def test_approval_bound_to_other_project_denied(self):
        approval = approval_for("github", "repo.read", "demo-project-2", github_scopes()["scopes"])
        receipt, allowed = self.run_gate(approval=approval)
        self.assertFalse(allowed)
        self.assertIn("approval_project_mismatch", receipt["reasons"])

    def test_missing_credential_descriptor_denied(self):
        for scope in ({"connector": "github", "scopes": github_scopes()["scopes"]},
                      {"connector": "github", "scopes": github_scopes()["scopes"],
                       "credentials": {"configured": False}},
                      {"connector": "github", "scopes": github_scopes()["scopes"],
                       "credentials": {"configured": "yes"}}):
            receipt, allowed = self.run_gate(scope=scope)
            self.assertFalse(allowed, scope)
            self.assertTrue(any(r.startswith("credential_") for r in receipt["reasons"]), scope)

    def test_window_too_long_and_future_approval_denied(self):
        long_approval = approval_for("github", "repo.read", PROJECT, github_scopes()["scopes"],
                                     issued=AS_OF - timedelta(hours=1),
                                     expires=AS_OF + timedelta(days=2))
        _, allowed = self.run_gate(approval=long_approval)
        self.assertFalse(allowed)
        future = approval_for("github", "repo.read", PROJECT, github_scopes()["scopes"],
                              issued=AS_OF + timedelta(hours=1),
                              expires=AS_OF + timedelta(hours=2))
        receipt, allowed = self.run_gate(approval=future)
        self.assertFalse(allowed)
        self.assertIn("approval_not_yet_valid", receipt["reasons"])

    def test_every_connector_allows_with_its_first_capability(self):
        for cid in IDS:
            entry = REGISTRY["connectors"][cid]
            action = entry["capabilities"][0]
            scope = {"connector": cid, "scopes": list(entry["required_scopes"]),
                     "credentials": {"configured": True}}
            approval = approval_for(cid, action, PROJECT, scope["scopes"])
            receipt, allowed = gate.evaluate(cid, action, PROJECT, scope, approval,
                                             as_of=AS_OF, registry=REGISTRY)
            self.assertTrue(allowed, (cid, receipt["reasons"]))


class CliTests(unittest.TestCase):
    def run_cli(self, *args):
        return subprocess.run([sys.executable, str(HERE / "check.py"), *args],
                              capture_output=True, text=True, timeout=30)

    def test_cli_allow_exit0_and_deny_exit1_with_receipt_file(self):
        scope_path = HERE / "fixtures" / "scope-github.json"
        approval = approval_for("github", "repo.read", PROJECT, github_scopes()["scopes"])
        with tempfile.TemporaryDirectory() as tmp:
            approval_path = Path(tmp) / "approval.json"
            approval_path.write_text(json.dumps(approval), encoding="utf-8")
            out_path = Path(tmp) / "receipt.json"
            ok = self.run_cli("--connector", "github", "--action", "repo.read",
                              "--project", PROJECT, "--scope", str(scope_path),
                              "--approval", str(approval_path), "--as-of", fmt(AS_OF),
                              "--out", str(out_path), "--receipt-dir", tmp)
            self.assertEqual(ok.returncode, 0, ok.stderr)
            self.assertEqual(json.loads(ok.stdout)["decision"], "allow")
            self.assertEqual(json.loads(out_path.read_text())["decision"], "allow")

            bad = self.run_cli("--connector", "github", "--action", "repo.read",
                               "--project", PROJECT, "--scope", str(scope_path),
                               "--approval", str(approval_path), "--as-of", "2027-01-01T00:00:00Z")
            self.assertEqual(bad.returncode, 1)
            self.assertEqual(json.loads(bad.stdout)["decision"], "deny")

    def test_cli_malformed_scope_file_denies_not_crashes(self):
        with tempfile.TemporaryDirectory() as tmp:
            broken = Path(tmp) / "scope.json"
            broken.write_text("{not json", encoding="utf-8")
            approval_path = Path(tmp) / "approval.json"
            approval_path.write_text("{}", encoding="utf-8")
            result = self.run_cli("--connector", "github", "--action", "repo.read",
                                  "--project", PROJECT, "--scope", str(broken),
                                  "--approval", str(approval_path), "--as-of", fmt(AS_OF))
            self.assertEqual(result.returncode, 1)
            self.assertIn("malformed_input", json.loads(result.stdout)["reasons"][0])


class FigmaTests(unittest.TestCase):
    def test_fixture_summary(self):
        summary = figma.validate(base_descriptor())
        self.assertEqual(summary["pages"], 1)
        self.assertEqual(summary["frames"], 2)
        self.assertEqual(summary["components"], 1)
        self.assertEqual(summary["instances"], 1)
        self.assertEqual(summary["text_styles"],
                         {"style/body": 2, "style/button": 1, "style/h1": 1})
        self.assertEqual(summary["component_keys"], {"comp/button/primary": 2})
        self.assertEqual(summary["hidden_nodes"], 1)
        kinds = [r["kind"] for r in summary["visual_requirements"]]
        self.assertEqual(kinds, ["frame", "text", "frame", "text", "component", "text", "instance"])

    def touch(self, mutate):
        descriptor = copy.deepcopy(base_descriptor())
        mutate(descriptor)
        with self.assertRaises(figma.DescriptorError):
            figma.validate(descriptor)

    def test_schema_violations(self):
        self.touch(lambda d: d.update(schema="other@9"))
        self.touch(lambda d: d.pop("nodes"))
        self.touch(lambda d: d.update(nodes=[]))
        self.touch(lambda d: d.update(extra=True))
        self.touch(lambda d: d["nodes"][0].update(type="WIDGET"))
        self.touch(lambda d: d["nodes"][0].update(secret="synthetic"))
        self.touch(lambda d: d["nodes"][0].update(id="bad id with spaces"))
        self.touch(lambda d: d["file"].update(key="has space"))
        self.touch(lambda d: d["nodes"][0]["children"][0]["children"][0]["children"][1].update(visible="yes"))

    def test_credential_looking_strings_rejected(self):
        def set_text(d):
            first_text = d["nodes"][0]["children"][0]["children"][0]["children"][0]
            first_text["characters"] = "Use api_key=synthetic-example-value"
        self.touch(set_text)

        def set_name(d):
            d["nodes"][0]["children"][0]["name"] = "Copy from https://files.example.invalid/x"
        self.touch(set_name)

        def set_file_key(d):
            d["file"]["key"] = "sk-abcdefghijklmnop"
        self.touch(set_file_key)

    def test_duplicate_ids_rejected(self):
        def dupe(d):
            d["nodes"][0]["children"][0]["id"] = "0:0"
        self.touch(dupe)

    def test_oversize_and_too_deep_rejected(self):
        def too_many(d):
            page = d["nodes"][0]["children"][0]
            page["children"] = [{"id": "9:%d" % i, "type": "FRAME",
                                 "name": "Frame %d" % i} for i in range(1001)]
        self.touch(too_many)

        def too_deep(d):
            node = {"id": "d:16", "type": "FRAME", "name": "Deep"}
            for i in range(15, 0, -1):
                node = {"id": "d:%d" % i, "type": "GROUP", "name": "G%d" % i,
                        "children": [node]}
            d["nodes"] = [node]
        self.touch(too_deep)

    def test_cli_round_trip(self):
        result = subprocess.run([sys.executable, str(HERE / "figma.py"),
                                 str(HERE / "fixtures" / "figma-descriptor.json")],
                                capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)["pages"], 1)

        with tempfile.TemporaryDirectory() as tmp:
            bad = Path(tmp) / "bad.json"
            bad.write_text(json.dumps({"schema": "nope", "nodes": []}), encoding="utf-8")
            denied = subprocess.run([sys.executable, str(HERE / "figma.py"), str(bad)],
                                    capture_output=True, text=True, timeout=30)
            self.assertEqual(denied.returncode, 1)
            self.assertEqual(json.loads(denied.stdout)["decision"], "deny")


if __name__ == "__main__":
    unittest.main()
