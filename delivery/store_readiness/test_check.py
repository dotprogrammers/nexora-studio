"""Offline integration and policy tests. All data is fictional."""
from contextlib import redirect_stdout
import hashlib
import io
import json
from pathlib import Path
import plistlib
import shutil
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import check


HERE = Path(__file__).resolve().parent
CLOCK = "2026-12-15T12:00:00Z"


class PublisherReview(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name) / "fixture"
        self.example("google_play")

    def example(self, store):
        shutil.copytree(HERE / "examples" / store, self.root, dirs_exist_ok=True)
        self.data = json.loads((self.root / "release.json").read_bytes())
        self.auth = json.loads((self.root / "authorization.json").read_bytes())
        release = self.data["release"]
        self.selection = [release[key] for key in ("store", "destination", "action")]

    def save(self, rebind=False):
        if rebind:
            self.auth["release"] = dict(self.data["release"])
            self.auth["evidence_sha256"] = check.canonical_digest(self.data)
        for name, value in [("release", self.data), ("authorization", self.auth)]:
            (self.root / (name + ".json")).write_text(json.dumps(value), encoding="utf-8")

    def run_cli(self, expected=1, clock=CLOCK):
        store, destination, action = self.selection
        args = [str(self.root), "--store", store, "--destination", destination, "--action", action]
        if clock is not None:
            args += ["--as-of", clock]
        output = io.StringIO()
        with patch("socket.socket", side_effect=AssertionError("unexpected network access")), redirect_stdout(output):
            code = check.main(args)
        result = json.loads(output.getvalue())
        self.assertEqual(code, expected, result)
        self.assertTrue(result["offline_only"])
        self.assertFalse(result["upload_manifest"]["executable"])
        self.assertEqual(set(result["external_checks"].values()), {"unverified"})
        self.assertFalse(any(result["performed"].values()))
        if expected:
            self.assertEqual(result["status"], "blocked")
            self.assertTrue(result["issues"])
            self.assertEqual(result["upload_manifest"]["artifacts"], [])
            self.assertIsNone(result["upload_manifest"]["release"])
        return result

    def issue(self, field, reason, **kwargs):
        self.assertIn({"field": field, "reason": reason}, self.run_cli(**kwargs)["issues"])

    def test_both_synthetic_samples_are_deterministic_and_match_saved_reviews(self):
        for store in ("google_play", "apple"):
            with self.subTest(store=store):
                self.example(store)
                first = self.run_cli(0)
                self.assertEqual(first, self.run_cli(0))
                self.assertEqual(first["status"], "synthetic_pass")
                self.assertEqual(first["upload_manifest"]["release"], self.data["release"])
                self.assertEqual(len(first["upload_manifest"]["artifacts"]), 2)
                self.assertEqual(first, json.loads((HERE / "sample-output" / (store + ".json")).read_bytes()))

    def test_binary_changed_after_review(self):
        (self.root / "fixture.bin").write_bytes(b"changed bytes")
        self.issue("binary.sha256", "mismatched_digest")

    def test_stale_test_digest_even_when_evidence_reapproved(self):
        self.data["tests"][0]["binary_sha256"] = "0" * 64
        self.save(True)
        self.issue("tests[0].binary_sha256", "mismatched_digest")

    def test_wrong_destination_and_wider_action(self):
        self.example("apple")
        self.selection = ["apple", "app_store", "production"]
        result = self.run_cli(clock="2026-12-16T12:00:00Z")
        self.assertEqual(result, json.loads((HERE / "sample-output/blocked.json").read_bytes()))
        self.assertIn({"field": "authorization.release.destination", "reason": "mismatched_release"}, result["issues"])
        self.assertIn({"field": "prior.event", "reason": "wrong_stage"}, result["issues"])

    def test_cross_store_destination_and_testing_on_production_are_invalid(self):
        for target in (["google_play", "testflight", "upload"], ["apple", "app_store", "internal_testing"]):
            self.selection = target
            self.issue("selection", "unsupported_store_destination_or_action")

    def test_missing_test_evidence(self):
        self.data["tests"] = []
        self.save(True)
        self.issue("tests", "missing")

    def test_failed_test_blocks_even_with_another_pass(self):
        self.data["tests"].append(dict(self.data["tests"][0], receipt_id="fixture-other", result="failed"))
        self.save(True)
        self.issue("tests[1].result", "not_passed")

    def test_missing_human_permission(self):
        (self.root / "authorization.json").unlink()
        self.issue("authorization", "missing")

    def test_agent_or_truthy_string_cannot_approve(self):
        for actor, approved in [("agent", True), ("human", "true"), ("human", 1), ("human", False)]:
            self.auth.update(actor_type=actor, approved=approved)
            self.save()
            self.issue("authorization", "human_permission_required")

    def test_permission_expiry_is_exclusive(self):
        self.issue("authorization.expires_at", "expired", clock=self.auth["expires_at"])

    def test_permission_with_overlong_window_or_predating_evidence(self):
        self.auth["expires_at"] = "2026-12-16T09:00:00Z"
        self.save()
        self.issue("authorization.expires_at", "invalid_window")
        self.data["metadata"]["approved_at"] = "2026-12-15T09:00:00Z"
        self.save(True)
        self.issue("authorization.approved_at", "predates_evidence")

    def test_stale_and_future_evidence(self):
        for date, reason in [("2026-10-01T01:00:00Z", "stale"), ("2026-12-16T12:00:00Z", "future")]:
            self.data["tests"][0]["tested_at"] = date
            self.save(True)
            self.issue("tests[0].tested_at", reason)

    def test_metadata_change_invalidates_authorization(self):
        self.data["metadata"]["description"] += " Changed."
        self.save()
        self.issue("authorization.evidence_sha256", "stale_or_mismatched")

    def test_empty_metadata_and_undeclared_privacy_are_blocked(self):
        self.data["metadata"].update(title=" ", approved=False)
        self.data["privacy"].update(form="app_privacy", collects_data=None)
        self.save(True)
        result = self.run_cli()
        self.assertTrue({"metadata.title", "metadata.approved", "privacy.form", "privacy.collects_data"}
                        <= {item["field"] for item in result["issues"]})

    def test_screen_missing_corrupt_or_replaced(self):
        screen = self.root / "screenshot-01.png"
        screen.unlink()
        self.issue("screenshots[0]", "missing_file")
        screen.write_bytes(b"not a PNG")
        self.issue("screenshots[0].sha256", "mismatched_digest")
        self.data["screenshots"][0]["sha256"] = hashlib.sha256(screen.read_bytes()).hexdigest()
        self.save(True)
        self.issue("screenshots[0]", "invalid_or_unsafe")

    def test_refuses_symlink_files(self):
        binary = self.root / "fixture.bin"
        target = self.root.parent / "copied-fixture"
        binary.rename(target)
        try:
            binary.symlink_to(target)
        except OSError:
            self.skipTest("symlink creation is unavailable")
        self.issue("binary", "invalid_or_unsafe")

    def test_missing_or_invalid_release_fields(self):
        self.data["release"].update(product_id="../bad", version="latest", build=True)
        self.save(True)
        result = self.run_cli()
        self.assertTrue({"release.product_id", "release.version", "release.build"}
                        <= {item["field"] for item in result["issues"]})

    def test_malformed_json_duplicate_keys_and_nonfinite_numbers(self):
        for value in (b"[]", b"{}", b'{"schema":1,"schema":2}', b'{"n":NaN}', b"\xff", b"[" * 1024):
            (self.root / "release.json").write_bytes(value)
            self.run_cli()

    def test_unexpected_fields_are_not_echoed(self):
        self.data["extra_unrecognized"] = "DO-NOT-REPEAT-THIS-FIXTURE"
        self.save(True)
        result = self.run_cli()
        self.assertNotIn("DO-NOT-REPEAT", json.dumps(result))
        self.assertNotIn("extra_unrecognized", json.dumps(result))

    def test_synthetic_clock_cannot_backdate_a_real_review(self):
        self.data["synthetic"] = False
        self.save(True)
        self.issue("clock", "override_forbidden_for_real_evidence")

    def test_no_production_without_matching_prior_review_receipt(self):
        self.example("apple")
        self.selection = ["apple", "app_store", "production"]
        self.data["release"].update(destination="app_store", action="production")
        self.data["prior"].update(destination="app_store", event="uploaded")
        self.save(True)
        self.issue("prior.event", "wrong_stage")
        self.data["prior"]["event"] = "review_approved"
        self.save(True)
        self.assertEqual(self.run_cli(0)["status"], "synthetic_pass")

    def test_submission_approval_never_covers_production(self):
        self.example("apple")
        self.selection = ["apple", "app_store", "submission"]
        self.data["release"].update(destination="app_store", action="submission")
        self.data["prior"].update(destination="app_store", event="uploaded")
        self.save(True)
        self.run_cli(0)
        self.selection[2] = "production"
        self.data["release"]["action"] = "production"
        self.data["prior"]["event"] = "review_approved"
        self.save()
        self.issue("authorization.release.action", "mismatched_release")

    def test_non_synthetic_archive_path_checks_apple_bundle_identity(self):
        self.example("apple")
        scope = self.data["release"]
        with zipfile.ZipFile(self.root / "release.ipa", "w") as package:
            package.writestr("Payload/Example.app/Info.plist", plistlib.dumps({
                "CFBundleIdentifier": "org.example.other", "CFBundleVersion": scope["build"],
                "CFBundleShortVersionString": scope["version"]}))
        self.use_archive("release.ipa")
        self.assertIn({"field": "binary", "reason": "archive_or_identity_mismatch"}, self.real_branch()["issues"])

    def use_archive(self, name):
        digest = hashlib.sha256((self.root / name).read_bytes()).hexdigest()
        self.data["release"]["binary_sha256"] = digest
        self.data["tests"][0]["binary_sha256"] = digest
        if "prior" in self.data:
            self.data["prior"]["binary_sha256"] = digest
        self.auth["synthetic"] = self.data["synthetic"] = False
        self.save(True)

    def real_branch(self):
        return check.Review(self.root, *self.selection, check.timestamp(CLOCK)).run()

    def test_android_requires_bundle_markers_and_never_claims_signing(self):
        with zipfile.ZipFile(self.root / "release.aab", "w") as package:
            package.writestr("unrelated", b"fake")
        self.use_archive("release.aab")
        self.assertEqual(self.real_branch()["status"], "blocked")
        with zipfile.ZipFile(self.root / "release.aab", "w") as package:
            package.writestr("BundleConfig.pb", b"fixture")
            package.writestr("base/manifest/AndroidManifest.xml", b"fixture")
        self.use_archive("release.aab")
        result = self.real_branch()
        self.assertEqual(result["status"], "local_review_pass")
        self.assertEqual(result["external_checks"]["signing"], "unverified")
        self.assertFalse(any(result["performed"].values()))


if __name__ == "__main__":
    unittest.main()
