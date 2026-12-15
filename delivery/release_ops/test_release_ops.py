#!/usr/bin/env python3
"""Offline tests for the release-operations evidence tools.

Every case uses synthetic fixtures in ./fixtures and temporary directories. No
test contacts a provider, store, device or network endpoint; none reads an
environment variable, credential or account. Run with:

    python3 -B delivery/release_ops/test_release_ops.py
    python3 -m unittest discover -s delivery/release_ops -p 'test_*.py'
"""

import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone

HERE = Path(__file__).resolve().parent
FIXTURES = HERE / "fixtures"
sys.path.insert(0, str(HERE))

import device_matrix  # noqa: E402
import lesson  # noqa: E402
import qa_plan  # noqa: E402
import reconcile  # noqa: E402

UTC = timezone.utc


def read(name):
    with (FIXTURES / name).open("r", encoding="utf-8") as handle:
        return json.load(handle)


def run(script, *args, stdin=None):
    """Execute a tool as a subprocess and return (exit code, parsed JSON, stderr)."""
    completed = subprocess.run(
        [sys.executable, "-B", str(HERE / script), *args],
        input=stdin,
        capture_output=True,
        text=True,
    )
    payload = None
    if completed.stdout.strip():
        payload = json.loads(completed.stdout)
    return completed.returncode, payload, completed.stderr


class ToolContract(unittest.TestCase):
    """The four tools must behave identically as modules and as commands."""

    def test_scripts_have_no_network_or_credential_imports(self):
        forbidden = (
            "import socket",
            "import ssl",
            "import urllib",
            "import http.client",
            "import ftplib",
            "import smtplib",
            "import requests",
            "subprocess",
            "os.environ",
            "getenv",
            "import keyring",
            "import boto3",
        )
        for script in ("reconcile.py", "qa_plan.py", "lesson.py", "device_matrix.py"):
            source = (HERE / script).read_text(encoding="utf-8")
            for token in forbidden:
                self.assertNotIn(token, source, "%s must not reference %s" % (script, token))

    def test_no_writes_to_the_caller_files(self):
        """Tools must not modify the fixtures they are given."""
        before = {
            path.name: hashlib.sha256(path.read_bytes()).hexdigest()
            for path in FIXTURES.iterdir()
        }
        run("reconcile.py", "--evidence", str(FIXTURES / "reconcile-clean.evidence.json"),
            "--receipts", str(FIXTURES / "reconcile-clean.receipts.json"))
        run("qa_plan.py", str(FIXTURES / "qa_plan-mobile.json"))
        run("lesson.py", "--proposal", str(FIXTURES / "lesson-proposal.json"),
            "--review", str(FIXTURES / "lesson-review-approve.json"))
        run("device_matrix.py", str(FIXTURES / "device-ready.json"))
        after = {
            path.name: hashlib.sha256(path.read_bytes()).hexdigest()
            for path in FIXTURES.iterdir()
        }
        self.assertEqual(before, after)


class ReconcileTests(unittest.TestCase):
    def test_clean_set_reconciles_and_exits_zero(self):
        code, report, _ = run(
            "reconcile.py",
            "--evidence", str(FIXTURES / "reconcile-clean.evidence.json"),
            "--receipts", str(FIXTURES / "reconcile-clean.receipts.json"),
        )
        self.assertEqual(code, 0)
        self.assertTrue(report["summary"]["reconciled"])
        self.assertEqual(report["double_count"], [])
        verdicts = {entry["run_id"]: entry["verdict"] for entry in report["runs"]}
        self.assertEqual(verdicts["run-0001"], "matched")
        self.assertEqual(verdicts["run-0003"], "not_required_failed")

    def test_succeeded_only_totals_exclude_failed_runs(self):
        code, report, _ = run(
            "reconcile.py",
            "--evidence", str(FIXTURES / "reconcile-clean.evidence.json"),
            "--receipts", str(FIXTURES / "reconcile-clean.receipts.json"),
        )
        self.assertEqual(code, 0)
        succeeded = report["totals"]["evidence_succeeded_only"]
        all_runs = report["totals"]["evidence_all_runs"]
        self.assertEqual(succeeded["runs"], 4)
        self.assertEqual(all_runs["runs"], 5)
        self.assertAlmostEqual(succeeded["cost_usd"], 0.0729, places=9)
        self.assertEqual(
            report["totals"]["receipts_succeeded_only"]["lines"], len(read("reconcile-clean.receipts.json")["lines"])
        )

    def test_failed_run_without_receipts_is_not_required(self):
        report = reconcile.reconcile(
            reconcile.parse_evidence(read("reconcile-clean.evidence.json")),
            reconcile.parse_receipts(read("reconcile-clean.receipts.json")),
        )
        failed = [entry for entry in report["runs"] if entry["status"] == "failed"]
        self.assertEqual(len(failed), 1)
        self.assertEqual(failed[0]["differences"], [])
        self.assertEqual(report["advisories"], [])

    def test_cost_mismatch_is_reported_per_run_and_blocks(self):
        code, report, _ = run(
            "reconcile.py",
            "--evidence", str(FIXTURES / "reconcile-mismatch.evidence.json"),
            "--receipts", str(FIXTURES / "reconcile-mismatch.receipts.json"),
        )
        self.assertEqual(code, 1)
        self.assertFalse(report["summary"]["reconciled"])
        entry = {item["run_id"]: item for item in report["runs"]}["run-0001"]
        self.assertEqual(entry["verdict"], "mismatch")
        self.assertEqual(entry["differences"][0]["field"], "cost_usd")
        self.assertAlmostEqual(entry["differences"][0]["delta"], 0.006, places=9)
        blocked = [item["detail"] for item in report["discrepancies"] if item["kind"] == "run"]
        self.assertEqual([item["run_id"] for item in blocked], ["run-0001"])

    def test_missing_receipt_for_a_succeeded_run_blocks(self):
        evidence = read("reconcile-clean.evidence.json")
        receipts = read("reconcile-clean.receipts.json")
        receipts["lines"] = [line for line in receipts["lines"] if line["run_id"] != "run-0004"]
        report = reconcile.reconcile(
            reconcile.parse_evidence(evidence), reconcile.parse_receipts(receipts)
        )
        entry = {item["run_id"]: item for item in report["runs"]}["run-0004"]
        self.assertEqual(entry["verdict"], "missing_receipt")
        self.assertFalse(report["summary"]["reconciled"])

    def test_retry_duplicate_lines_are_detected(self):
        code, report, _ = run(
            "reconcile.py",
            "--evidence", str(FIXTURES / "reconcile-double-count.evidence.json"),
            "--receipts", str(FIXTURES / "reconcile-double-count.receipts.json"),
        )
        self.assertEqual(code, 1)
        kinds = {item["kind"]: item for item in report["double_count"]}
        self.assertIn("retry", kinds)
        self.assertEqual(kinds["retry"]["run_id"], "run-0010")
        self.assertEqual(len(kinds["retry"]["duplicate_lines"]), 2)

    def test_parallel_group_sharing_receipts_is_detected(self):
        _, report, _ = run(
            "reconcile.py",
            "--evidence", str(FIXTURES / "reconcile-double-count.evidence.json"),
            "--receipts", str(FIXTURES / "reconcile-double-count.receipts.json"),
        )
        parallel = [item for item in report["double_count"] if item["kind"] == "parallel"]
        self.assertEqual(len(parallel), 1)
        self.assertEqual(parallel[0]["parallel_key"], "fanout-1")
        self.assertEqual(parallel[0]["runs"], ["run-0011", "run-0012"])

    def test_retry_multiplier_billing_is_detected_without_duplicate_lines(self):
        evidence = {
            "runs": [
                {"id": "run-9000", "provider": "synthetic", "model": "demo", "tokens_in": 100,
                 "tokens_out": 50, "cost_usd": 0.002, "started_at": "2026-12-03T00:00:00Z",
                 "ended_at": "2026-12-03T00:00:03Z", "retries": 2, "parallel_key": "",
                 "status": "succeeded"}
            ]
        }
        receipts = {
            "lines": [{"run_id": "run-9000", "tokens_in": 300, "tokens_out": 150, "cost_usd": 0.006}]
        }
        report = reconcile.reconcile(
            reconcile.parse_evidence(evidence), reconcile.parse_receipts(receipts)
        )
        kinds = {item["kind"] for item in report["double_count"]}
        self.assertIn("retry", kinds)
        self.assertFalse(report["summary"]["reconciled"])

    def test_orphan_receipt_is_detected(self):
        evidence = read("reconcile-clean.evidence.json")
        receipts = read("reconcile-clean.receipts.json")
        receipts["lines"].append({"run_id": "run-9999", "tokens_in": 10, "tokens_out": 5, "cost_usd": 0.001})
        report = reconcile.reconcile(
            reconcile.parse_evidence(evidence), reconcile.parse_receipts(receipts)
        )
        kinds = [item["kind"] for item in report["double_count"]]
        self.assertIn("orphan_receipt", kinds)
        self.assertFalse(report["summary"]["reconciled"])

    def test_billed_failed_run_is_an_advisory_not_a_blocker(self):
        evidence = read("reconcile-clean.evidence.json")
        receipts = read("reconcile-clean.receipts.json")
        receipts["lines"].append(
            {"run_id": "run-0003", "tokens_in": 10, "tokens_out": 0, "cost_usd": 0.0002}
        )
        report = reconcile.reconcile(
            reconcile.parse_evidence(evidence), reconcile.parse_receipts(receipts)
        )
        self.assertTrue(report["summary"]["reconciled"])
        self.assertEqual([item["kind"] for item in report["advisories"]], ["failed_run_billed"])

    def test_duplicate_run_ids_and_bad_status_are_rejected(self):
        evidence = read("reconcile-clean.evidence.json")
        evidence["runs"].append(dict(evidence["runs"][0]))
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "evidence.json"
            path.write_text(json.dumps(evidence), encoding="utf-8")
            code, payload, stderr = run(
                "reconcile.py",
                "--evidence", str(path),
                "--receipts", str(FIXTURES / "reconcile-clean.receipts.json"),
            )
        self.assertEqual(code, 2)
        self.assertIsNone(payload)
        self.assertIn("duplicated", stderr)

        evidence = read("reconcile-clean.evidence.json")
        evidence["runs"][0]["status"] = "unknown"
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "evidence.json"
            path.write_text(json.dumps(evidence), encoding="utf-8")
            code, _, stderr = run(
                "reconcile.py",
                "--evidence", str(path),
                "--receipts", str(FIXTURES / "reconcile-clean.receipts.json"),
            )
        self.assertEqual(code, 2)
        self.assertIn("status", stderr)

    def test_malformed_json_and_missing_file_exit_two(self):
        with tempfile.TemporaryDirectory() as folder:
            bad = Path(folder) / "bad.json"
            bad.write_text("{not json", encoding="utf-8")
            code, payload, stderr = run(
                "reconcile.py", "--evidence", str(bad),
                "--receipts", str(FIXTURES / "reconcile-clean.receipts.json"),
            )
            self.assertEqual(code, 2)
            self.assertIsNone(payload)
            self.assertIn("invalid input", stderr)
            code, _, _ = run(
                "reconcile.py", "--evidence", str(Path(folder) / "absent.json"),
                "--receipts", str(FIXTURES / "reconcile-clean.receipts.json"),
            )
            self.assertEqual(code, 2)


class QaPlanTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.request = read("qa_plan-mobile.json")
        cls.plan = qa_plan.build(cls.request)

    def test_plan_is_deterministic(self):
        again = qa_plan.build(read("qa_plan-mobile.json"))
        self.assertEqual(
            json.dumps(self.plan, sort_keys=True), json.dumps(again, sort_keys=True)
        )
        code, payload, _ = run("qa_plan.py", str(FIXTURES / "qa_plan-mobile.json"))
        self.assertEqual(code, 0)
        self.assertEqual(json.dumps(payload, sort_keys=True), json.dumps(self.plan, sort_keys=True))

    def test_checks_carry_the_documented_fields(self):
        required = {"id", "control", "tool", "evidence_required", "blocking", "stage", "status"}
        self.assertTrue(self.plan["checks"])
        for check in self.plan["checks"]:
            self.assertTrue(required.issubset(check), check["id"])
            self.assertIn(check["tool"], ("offline", "device", "store"))
            self.assertIn(check["stage"], qa_plan.STAGES)
            self.assertTrue(check["evidence_required"].strip())

    def test_stage_order_and_numbering(self):
        self.assertEqual(
            self.plan["stages"], ["plan", "build", "test", "device", "store", "release"]
        )
        order = [qa_plan.STAGES.index(check["stage"]) for check in self.plan["checks"]]
        self.assertEqual(order, sorted(order))
        self.assertEqual(
            [check["order"] for check in self.plan["checks"]],
            list(range(1, len(self.plan["checks"]) + 1)),
        )

    def test_nothing_passes_on_a_plan_alone(self):
        self.assertEqual(self.plan["summary"]["passed"], 0)
        self.assertFalse(self.plan["connected"])

    def test_device_and_store_checks_are_evidence_gated(self):
        gated = [check for check in self.plan["checks"] if check["tool"] != "offline"]
        self.assertTrue(gated)
        for check in gated:
            self.assertEqual(check["status"], "evidence_gated")
            self.assertNotEqual(check.get("self_certifiable"), True)

    def test_store_review_and_device_execution_cannot_self_certify(self):
        ids = {check["id"] for check in self.plan["checks"]}
        self.assertIn("android:store-review", ids)
        self.assertIn("android:device-matrix-execution", ids)
        self.assertIn("ios:signing-verification", ids)
        for check in self.plan["checks"]:
            if check["control"] in qa_plan.NEVER_SELF_CERTIFIED:
                self.assertFalse(check["self_certifiable"])
                self.assertIn("gate", check)

    def test_one_check_per_target_and_control(self):
        ids = [check["id"] for check in self.plan["checks"]]
        self.assertEqual(len(ids), len(set(ids)))

    def test_stack_families_filter_inapplicable_controls(self):
        # The mobile fixture requests no data stack control, so a control that
        # only applies to data/backend is filtered out.
        controls = {check["control"] for check in self.plan["checks"]}
        self.assertNotIn("migration-rehearsal", controls)
        self.assertIn("unit-suite", controls)

    def test_unknown_stack_and_target_are_reported_and_exit_one(self):
        code, payload, _ = run("qa_plan.py", str(FIXTURES / "qa_plan-unknown.json"))
        self.assertEqual(code, 1)
        self.assertTrue(payload["rejected"])
        self.assertEqual(payload["unknowns"]["stacks"], ["zx-spectrum-basic"])
        self.assertEqual(payload["unknowns"]["targets"], ["beos"])
        # An unknown stack must not silently drop the generic controls.
        self.assertTrue(payload["summary"]["checks"] > 0)

    def test_unknown_control_is_rejected(self):
        request = dict(self.request, controls=list(self.request["controls"]) + ["made-up-control"])
        with self.assertRaises(qa_plan.Invalid):
            qa_plan.build(request)

    def test_empty_controls_or_targets_are_rejected(self):
        for broken in (
            dict(self.request, controls=[]),
            dict(self.request, targets=[]),
            dict(self.request, stack=""),
        ):
            with self.assertRaises(qa_plan.Invalid):
                qa_plan.build(broken)

    def test_malformed_input_exits_two(self):
        with tempfile.TemporaryDirectory() as folder:
            bad = Path(folder) / "request.json"
            bad.write_text("[1, 2, 3]", encoding="utf-8")
            code, payload, stderr = run("qa_plan.py", str(bad))
        self.assertEqual(code, 2)
        self.assertIsNone(payload)
        self.assertIn("invalid input", stderr)

    def test_stdin_and_file_inputs_agree(self):
        text = json.dumps(self.request)
        code, payload, _ = run("qa_plan.py", "-", stdin=text)
        self.assertEqual(code, 0)
        self.assertEqual(json.dumps(payload, sort_keys=True), json.dumps(self.plan, sort_keys=True))


class LessonTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.proposal = read("lesson-proposal.json")
        cls.approval = read("lesson-review-approve.json")
        cls.rejection = read("lesson-review-reject.json")

    def evaluate(self, proposal, review):
        return lesson.evaluate(
            lesson.parse_proposal(proposal),
            lesson.parse_review(review) if review is not None else None,
            now=datetime(2026, 12, 12, tzinfo=UTC),
        )

    def test_fingerprint_is_stable_across_whitespace(self):
        a = lesson.fingerprint("Title here", "Body  text\nwith lines", "proj")
        b = lesson.fingerprint(" Title here ", "Body text with lines", " PROJ ")
        self.assertEqual(a, b)
        self.assertEqual(len(a), 64)

    def test_fingerprint_changes_with_content(self):
        a = lesson.fingerprint("Title", "Body one", "proj")
        b = lesson.fingerprint("Title", "Body two", "proj")
        self.assertNotEqual(a, b)

    def test_approved_review_promotes_and_never_applies(self):
        result = self.evaluate(self.proposal, self.approval)
        self.assertTrue(result["promotable"])
        self.assertEqual(result["blockers"], [])
        self.assertEqual(result["fingerprint"], self.approval["fingerprint"])
        packet = result["packet"]
        self.assertFalse(packet["applied"])
        self.assertEqual(packet["applies_to"], [])
        self.assertTrue(packet["requires_project_owner_action"])
        self.assertIn("content", packet)

    def test_unreviewed_proposal_is_blocked_and_withholds_content(self):
        result = self.evaluate(self.proposal, None)
        self.assertFalse(result["promotable"])
        self.assertIn("review_missing", result["blockers"])
        self.assertTrue(result["packet"]["withheld_content"])
        self.assertNotIn("content", result["packet"])

    def test_rejected_review_blocks(self):
        result = self.evaluate(self.proposal, self.rejection)
        self.assertFalse(result["promotable"])
        self.assertIn("review_rejected", result["blockers"])

    def test_edited_content_makes_the_review_stale(self):
        result = self.evaluate(read("lesson-proposal-edited.json"), self.approval)
        self.assertFalse(result["promotable"])
        self.assertIn("review_stale", result["blockers"])
        self.assertFalse(result["review"]["matches_fingerprint"])

    def test_review_without_fingerprint_cannot_be_tied_to_text(self):
        review = dict(self.approval)
        review.pop("fingerprint")
        result = self.evaluate(self.proposal, review)
        self.assertFalse(result["promotable"])
        self.assertIn("review_fingerprint_missing", result["blockers"])

    def test_non_independent_reviewer_is_blocked(self):
        review = dict(self.approval, reviewer=self.proposal["source_project"])
        result = self.evaluate(self.proposal, review)
        self.assertFalse(result["promotable"])
        self.assertIn("review_not_independent", result["blockers"])

    def test_expired_review_is_blocked(self):
        review = dict(self.approval, at="2024-01-01T00:00:00Z")
        result = self.evaluate(self.proposal, review)
        self.assertFalse(result["promotable"])
        self.assertIn("review_expired", result["blockers"])

    def test_credential_like_content_is_rejected_and_redacted(self):
        code, payload, _ = run(
            "lesson.py",
            "--proposal", str(FIXTURES / "lesson-proposal-credential.json"),
            "--review", str(FIXTURES / "lesson-review-approve.json"),
        )
        self.assertEqual(code, 1)
        self.assertFalse(payload["promotable"])
        self.assertIn("credential_like_content", payload["blockers"])
        categories = {finding["category"] for finding in payload["findings"]}
        self.assertIn("github_token", categories)
        self.assertIn("aws_access_key", categories)
        self.assertIn("assigned_secret", categories)
        blob = json.dumps(payload)
        self.assertNotIn("ghp_" + "a" * 36, blob)
        self.assertNotIn("AKIA" + "Q" * 16, blob)
        self.assertNotIn("hunter2synthetic", blob)
        self.assertTrue(payload["packet"]["withheld_content"])

    def test_credential_in_title_is_detected(self):
        result = self.evaluate(
            dict(self.proposal, title="Rotate AKIA" + "Z" * 16 + " before release"), self.approval
        )
        self.assertIn("credential_like_content", result["blockers"])

    def test_oversized_and_tiny_content_are_rejected(self):
        big = self.evaluate(dict(self.proposal, content="x" * (lesson.MAX_CONTENT + 1)), self.approval)
        self.assertIn("content_exceeds_%d_characters" % lesson.MAX_CONTENT, big["blockers"])
        small = self.evaluate(dict(self.proposal, content="too short"), self.approval)
        self.assertIn("content_below_%d_characters" % lesson.MIN_CONTENT, small["blockers"])

    def test_invalid_review_decision_and_proposal_shape_exit_two(self):
        with tempfile.TemporaryDirectory() as folder:
            bad = Path(folder) / "review.json"
            bad.write_text(json.dumps({"reviewer": "someone", "decision": "maybe",
                                       "at": "2026-12-10T12:00:00Z"}), encoding="utf-8")
            code, payload, stderr = run(
                "lesson.py", "--proposal", str(FIXTURES / "lesson-proposal.json"),
                "--review", str(bad),
            )
        self.assertEqual(code, 2)
        self.assertIsNone(payload)
        self.assertIn("decision", stderr)

        with tempfile.TemporaryDirectory() as folder:
            bad = Path(folder) / "proposal.json"
            bad.write_text(json.dumps({"title": "t", "content": "c"}), encoding="utf-8")
            code, _, stderr = run("lesson.py", "--proposal", str(bad))
        self.assertEqual(code, 2)
        self.assertIn("source_project", stderr)

    def test_module_and_cli_agree_on_approval(self):
        code, payload, _ = run(
            "lesson.py",
            "--proposal", str(FIXTURES / "lesson-proposal.json"),
            "--review", str(FIXTURES / "lesson-review-approve.json"),
        )
        self.assertEqual(code, 0)
        self.assertEqual(payload["fingerprint"], self.approval["fingerprint"])
        self.assertTrue(payload["promotable"])


class DeviceMatrixTests(unittest.TestCase):
    def load(self, name):
        return device_matrix.parse(read(name))

    def test_target_with_matching_receipts_is_ready(self):
        code, report, _ = run("device_matrix.py", str(FIXTURES / "device-ready.json"))
        self.assertEqual(code, 1)  # two other targets are still blocked
        android = {item["target"]: item for item in report["targets"]}["android-phone"]
        self.assertEqual(android["status"], "ready")
        self.assertEqual(android["missing"], [])
        self.assertEqual(
            sorted(slot["slot"] for slot in android["satisfied"]), ["runtime", "signing"]
        )
        self.assertEqual(report["summary"]["ready_targets"], ["android-phone"])

    def test_declaration_alone_never_makes_a_target_ready(self):
        _, report, _ = run("device_matrix.py", str(FIXTURES / "device-ready.json"))
        iphone = {item["target"]: item for item in report["targets"]}["iphone-15"]
        self.assertEqual(iphone["status"], "blocked")
        self.assertEqual(sorted(slot["slot"] for slot in iphone["missing"]), ["runtime", "signing"])
        for slot in iphone["missing"]:
            self.assertFalse(slot["self_certifiable"])

    def test_macos_requires_notarization_evidence(self):
        _, report, _ = run("device_matrix.py", str(FIXTURES / "device-ready.json"))
        mac = {item["target"]: item for item in report["targets"]}["mac-desktop"]
        self.assertEqual(mac["status"], "blocked")
        slots = {slot["slot"] for slot in mac["missing"]}
        self.assertIn("notarization", slots)
        self.assertEqual(mac["signing_requirement"], "Developer ID signing identity")

    def test_assertion_records_and_wrong_digests_stay_blocked(self):
        code, report, _ = run("device_matrix.py", str(FIXTURES / "device-blocked.json"))
        self.assertEqual(code, 1)
        self.assertEqual(report["summary"]["ready"], 0)
        android = {item["target"]: item for item in report["targets"]}["android-phone"]
        reasons = {slot["slot"]: slot["reason"] for slot in android["missing"]}
        self.assertIn("not assertion", reasons["runtime"])
        self.assertIn("not an artifact of this target", reasons["signing"])

    def test_receipt_without_evidence_digest_is_blocked(self):
        artifacts, requirements, receipts = self.load("device-ready.json")
        for receipt in receipts:
            receipt["evidence_sha256"] = None
        report = device_matrix.evaluate(artifacts, requirements, receipts)
        android = {item["target"]: item for item in report["targets"]}["android-phone"]
        self.assertEqual(android["status"], "blocked")
        self.assertIn("no evidence digest", android["missing"][0]["reason"])

    def test_all_ready_exits_zero(self):
        document = read("device-ready.json")
        document["requirements"] = [document["requirements"][0]]
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "matrix.json"
            path.write_text(json.dumps(document), encoding="utf-8")
            code, report, _ = run("device_matrix.py", str(path))
        self.assertEqual(code, 0)
        self.assertEqual(report["summary"]["ready_targets"], ["android-phone"])

    def test_notarization_on_non_macos_requirement_is_rejected(self):
        document = read("device-ready.json")
        document["requirements"][0]["slots"] = ["runtime", "notarization"]
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "matrix.json"
            path.write_text(json.dumps(document), encoding="utf-8")
            code, payload, stderr = run("device_matrix.py", str(path))
        self.assertEqual(code, 2)
        self.assertIsNone(payload)
        self.assertIn("notarization", stderr)

    def test_artifact_kind_must_match_the_platform(self):
        document = read("device-ready.json")
        document["artifacts"][0]["kind"] = "ipa"
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "matrix.json"
            path.write_text(json.dumps(document), encoding="utf-8")
            code, _, stderr = run("device_matrix.py", str(path))
        self.assertEqual(code, 2)
        self.assertIn("not a android artifact kind", stderr)

    def test_bad_digest_is_rejected(self):
        document = read("device-ready.json")
        document["artifacts"][0]["sha256"] = "not-a-digest"
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "matrix.json"
            path.write_text(json.dumps(document), encoding="utf-8")
            code, _, stderr = run("device_matrix.py", str(path))
        self.assertEqual(code, 2)
        self.assertIn("sha256", stderr)

    def test_duplicate_target_requirement_is_rejected(self):
        document = read("device-ready.json")
        document["requirements"].append(dict(document["requirements"][0]))
        with self.assertRaises(device_matrix.Invalid):
            device_matrix.parse(document)


if __name__ == "__main__":
    unittest.main(verbosity=2)
