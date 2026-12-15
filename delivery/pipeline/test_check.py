#!/usr/bin/env python3
"""Offline tests for check.py. Run: python3 -m unittest test_check -v"""
import copy
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check  # noqa: E402

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SPEC = json.loads((ROOT / "web/public/examples/fieldwork-blueprint.json").read_text())
POLICY = json.loads((HERE / "sample-policy.json").read_text())
EXPECTED_DIGEST = "f17071ddda17f65e61c153bab9b08642e926a5b248dca1bfc227343af8a307ee"


class ComputePlanTest(unittest.TestCase):
    def test_fieldwork_plan_shape_digest_stages_and_blockers(self):
        plan = check.compute_plan(copy.deepcopy(SPEC), copy.deepcopy(POLICY))
        self.assertEqual(list(plan), ["digest", "stages", "blockers", "receipts"])
        self.assertEqual(plan["digest"], EXPECTED_DIGEST)
        self.assertEqual([(s["environment"], s["target"]) for s in plan["stages"]],
                         [("development", "linux"), ("staging", "containers"),
                          ("production", "web")])
        self.assertEqual(plan["stages"][0]["waves"],
                         [["identity", "reporting"], ["observations", "media"],
                          ["synchronization"], ["field-gateway"]])
        self.assertTrue(plan["stages"][2]["requires_approval"])
        self.assertFalse(plan["stages"][0]["requires_approval"])
        codes = [b["code"] for b in plan["blockers"]]
        self.assertIn("design-only-service", codes)
        self.assertEqual(codes.count("unknown-target"), 4)
        reporting = plan["stages"][0]["artifact_verification"][-1]
        self.assertEqual(reporting, {"service": "reporting", "mode": "design-only", "ready": False})
        for receipt in plan["receipts"]:
            self.assertEqual(receipt["evidence"], "pending")
            self.assertTrue(receipt["required"])

    def test_disabled_target_is_excluded_and_blocked(self):
        policy = copy.deepcopy(POLICY)
        policy["targets"][1]["enabled"] = False
        plan = check.compute_plan(copy.deepcopy(SPEC), policy)
        self.assertEqual([s["target"] for s in plan["stages"]], ["linux", "web"])
        self.assertIn("disabled-target", [b["code"] for b in plan["blockers"]])

    def test_production_without_approval_produces_blocker(self):
        policy = copy.deepcopy(POLICY)
        policy["require_approval_for_production"] = False
        plan = check.compute_plan(copy.deepcopy(SPEC), policy)
        self.assertIn("production-approval-policy-missing",
                      [b["code"] for b in plan["blockers"]])
        self.assertFalse(plan["stages"][2]["requires_approval"])

    def test_custom_stack_and_dependent_stay_design_only(self):
        spec = copy.deepcopy(SPEC)
        spec["services"].append({"id": "zig-importer", "stack": "zig",
                                 "dependsOn": [], "store": "none", "protocol": "http"})
        spec["services"].append({"id": "zig-consumer", "stack": "node",
                                 "dependsOn": ["zig-importer"], "store": "none",
                                 "protocol": "http"})
        plan = check.compute_plan(spec, copy.deepcopy(POLICY))
        by = {v["service"]: v for v in plan["stages"][0]["artifact_verification"]}
        self.assertEqual(by["zig-importer"]["mode"], "design-only")
        self.assertEqual(by["zig-consumer"]["mode"], "design-only")

    def test_malformed_inputs_raise(self):
        bad = copy.deepcopy(POLICY)
        bad["targets"][0]["environment"] = "qa"
        with self.assertRaises(check.Invalid):
            check.compute_plan(copy.deepcopy(SPEC), bad)
        cycle = copy.deepcopy(SPEC)
        cycle["services"][0]["dependsOn"] = ["field-gateway"]
        with self.assertRaises(check.Invalid):
            check.compute_plan(cycle, copy.deepcopy(POLICY))


class CompareTest(unittest.TestCase):
    def setUp(self):
        self.plan = check.compute_plan(copy.deepcopy(SPEC), copy.deepcopy(POLICY))

    def test_exact_match_passes(self):
        check.compare(copy.deepcopy(self.plan), copy.deepcopy(self.plan))

    def test_tampered_digest_fails(self):
        tampered = copy.deepcopy(self.plan)
        tampered["digest"] = "0" * 64
        with self.assertRaises(check.Mismatch):
            check.compare(self.plan, tampered)

    def test_reordered_wave_fails(self):
        tampered = copy.deepcopy(self.plan)
        tampered["stages"][0]["waves"][1] = list(reversed(tampered["stages"][0]["waves"][1]))
        with self.assertRaises(check.Mismatch):
            check.compare(self.plan, tampered)

    def test_missing_blocker_fails(self):
        tampered = copy.deepcopy(self.plan)
        tampered["blockers"] = [b for b in tampered["blockers"]
                                if b["code"] != "design-only-service"]
        with self.assertRaises(check.Mismatch):
            check.compare(self.plan, tampered)

    def test_production_no_approval_plan_fails_against_approval_policy(self):
        policy = copy.deepcopy(POLICY)
        policy["require_approval_for_production"] = False
        other = check.compute_plan(copy.deepcopy(SPEC), policy)
        with self.assertRaises(check.Mismatch):
            check.compare(self.plan, other)

    def test_forged_receipt_fails(self):
        tampered = copy.deepcopy(self.plan)
        tampered["receipts"][0]["evidence"] = "passed"
        with self.assertRaises(check.Mismatch):
            check.compare(self.plan, tampered)


if __name__ == "__main__":
    unittest.main()
