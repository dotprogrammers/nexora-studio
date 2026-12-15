#!/usr/bin/env python3
"""Synthetic local-only acceptance checks for the Creative extension."""
import copy
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import validate as v


def load(name):
    return json.loads((ROOT / "fixtures" / name).read_text())


class WorkflowTests(unittest.TestCase):
    def setUp(self):
        self.good = load("valid-workflows.json")

    def case(self, index):
        return copy.deepcopy(self.good["cases"][index])

    def bad(self, case, message):
        findings = v.validate_bundle({"cases": [case]})
        self.assertTrue(any(message in issue for issue in findings), findings)

    def test_all_twelve_workflows_accept_valid_metadata(self):
        self.assertEqual(len(self.good["cases"]), 12)
        for case in self.good["cases"]:
            with self.subTest(skill=case["skill"]):
                self.assertEqual(v.validate_bundle({"cases": [case]}), [])

    def test_all_twelve_workflows_reject_known_invalid_fixture(self):
        bad = load("invalid-workflows.json")["cases"]
        self.assertEqual({c["skill"] for c in bad}, {c["skill"] for c in self.good["cases"]})
        for case in bad:
            with self.subTest(skill=case["skill"]):
                self.bad(case, case["expectedError"])

    def test_metrics_match_hand_calculation(self):
        result = v.metrics(self.case(4)["payload"]["rows"])
        self.assertAlmostEqual(result["ctr"], 0.02)
        self.assertAlmostEqual(result["cpc"], 7 / 3)
        self.assertAlmostEqual(result["conversionRate"], 1 / 6)
        self.assertEqual(result["cpa"], 14)

    def test_zero_denominators_are_unavailable(self):
        row = self.case(4)["payload"]["rows"][0]
        row.update(spend=0, impressions=0, clicks=0, conversions=0)
        self.assertEqual(v.metrics([row]), dict(ctr=None, cpc=None, conversionRate=None, cpa=None))

    def test_negative_spend_is_rejected(self):
        c = self.case(4)
        c["payload"]["rows"][0]["spend"] = -1
        self.bad(c, "nonnegative")

    def test_nonfinite_metric_is_rejected(self):
        c = self.case(4)
        c["payload"]["rows"][0]["spend"] = float("nan")
        self.bad(c, "finite")

    def test_duplicate_export_rows_are_rejected(self):
        c = self.case(4)
        c["payload"]["rows"][1]["rowId"] = c["payload"]["rows"][0]["rowId"]
        self.bad(c, "row IDs must be unique")

    def test_incomparable_attribution_is_rejected(self):
        c = self.case(4)
        c["payload"]["rows"][1]["attribution"] = "view-through"
        self.bad(c, "incomparable")

    def test_click_only_conversion_model_is_enforced(self):
        c = self.case(4)
        c["payload"]["rows"][0]["conversions"] = 21
        self.bad(c, "exceed clicks")

    def test_alpha_store_graphic_is_rejected(self):
        c = self.case(1)
        c["payload"]["alpha"] = True
        self.bad(c, "transparency")

    def test_apple_device_specific_size_is_accepted(self):
        c = self.case(1)
        c["payload"].update(store="apple", slot="screenshot", width=1206, height=2622,
                            deviceFamily="synthetic-target-device",
                            acceptedSizes=[[1206, 2622], [2622, 1206]])
        self.assertEqual(v.validate_bundle({"cases": [c]}), [])
        c["payload"]["height"] = 2621
        self.bad(c, "unsupported declared Apple device size")

    def test_mismatched_capture_build_is_rejected(self):
        c = self.case(1)
        c["payload"]["captureBuild"] = "synthetic-old"
        self.bad(c, "build/locale mismatch")

    def test_no_derivatives_adaptation_is_held(self):
        c = self.case(2)
        c["payload"]["components"][0].update(license="CC-BY-ND-4.0", modified=True,
                                             attribution="Synthetic creator")
        self.bad(c, "NoDerivatives")

    def test_missing_attribution_is_rejected(self):
        c = self.case(2)
        c["payload"]["components"][0]["license"] = "CC-BY-4.0"
        self.bad(c, "attribution")

    def test_sharealike_needs_compatibility_review(self):
        c = self.case(2)
        c["payload"]["components"][0].update(license="CC-BY-SA-4.0", attribution="Synthetic creator")
        self.bad(c, "ShareAlike")

    def test_contrast_threshold_depends_on_text_class(self):
        c = self.case(2)
        c["payload"]["contrast"] = [{"textClass": "large", "ratio": 3}]
        self.assertEqual(v.validate_bundle({"cases": [c]}), [])
        c["payload"]["contrast"][0]["textClass"] = "normal"
        self.bad(c, "contrast fails")

    def test_complex_graphic_needs_text_equivalent(self):
        c = self.case(2)
        c["payload"]["longDescription"] = ""
        self.bad(c, "text equivalent")

    def test_campaign_url_rejects_personal_data(self):
        c = self.case(3)
        c["payload"]["destination"] += "&email=synthetic%40example.invalid"
        self.bad(c, "personal data")

    def test_duplicate_utm_is_rejected(self):
        c = self.case(3)
        c["payload"]["destination"] += "&utm_source=another"
        self.bad(c, "UTM values missing or duplicate")

    def test_experiment_needs_single_controlled_factor(self):
        c = self.case(5)
        c["payload"]["changedFactors"].append("audience")
        self.bad(c, "multiple factors")

    def test_held_claim_is_explicitly_not_ready(self):
        c = self.case(6)
        c["payload"]["claims"][0].update(sources=[], held=True)
        c["payload"]["readyForHandoff"] = False
        self.assertEqual(v.validate_bundle({"cases": [c]}), [])
        c["payload"]["readyForHandoff"] = True
        self.bad(c, "unresolved claim cannot be cleared")

    def test_caption_outside_duration_is_rejected(self):
        c = self.case(7)
        c["payload"]["captions"][-1]["end"] = 13
        self.bad(c, "exceeds duration")

    def test_unexplained_frame_rate_change_is_rejected(self):
        c = self.case(7)
        c["payload"]["fps"] = 24
        self.bad(c, "frame-rate conversion")

    def test_essential_visuals_need_description(self):
        c = self.case(7)
        c["payload"]["audioDescription"] = "not-provided"
        self.bad(c, "visual information")

    def test_observed_audience_need_requires_evidence(self):
        c = self.case(9)
        c["payload"]["pillars"][0]["sources"] = []
        self.bad(c, "observed need lacks evidence")

    def test_review_cannot_follow_publication(self):
        c = self.case(10)
        c["payload"]["items"][0]["reviewAt"] = "2027-01-12T11:00:00+06:00"
        self.bad(c, "review occurs after publication")

    def test_calendar_capacity_is_enforced(self):
        c = self.case(10)
        c["payload"]["dailyCapacity"]["Synthetic Creator"] = 1
        self.bad(c, "capacity exceeded")

    def test_nonexistent_dst_local_time_is_rejected(self):
        c = self.case(10)
        c["payload"]["items"] = [c["payload"]["items"][0]]
        c["payload"]["items"][0].update(
            timezone="America/New_York", readyAt="2027-03-14T00:30:00-05:00",
            reviewAt="2027-03-14T01:30:00-05:00", publishAt="2027-03-14T02:30:00-05:00")
        self.bad(c, "not valid in named timezone")

    def test_dst_fold_with_explicit_valid_offset_is_accepted(self):
        self.assertNotEqual(v.aware("2027-11-07T01:30:00-04:00", "America/New_York"),
                            v.aware("2027-11-07T01:30:00-05:00", "America/New_York"))

    def test_audit_unknown_rights_needs_review(self):
        c = self.case(11)
        c["payload"]["items"][0]["rights"] = "unknown"
        self.bad(c, "rights need review")

    def test_connected_operation_is_always_rejected(self):
        c = self.case(0)
        c["connectedOperation"] = True
        self.bad(c, "connected operations")

    def test_revision_specific_approval_is_enforced(self):
        c = self.case(0)
        c["revision"] = 2
        self.bad(c, "approval scope/revision mismatch")

    def test_destination_specific_approval_is_enforced(self):
        c = self.case(0)
        c["destination"] = "another-local-review"
        self.bad(c, "approval scope/revision mismatch")

    def test_non_synthetic_manifest_is_rejected(self):
        c = self.case(0)
        c["synthetic"] = False
        self.bad(c, "synthetic fixtures")

    def test_unknown_skill_does_not_run(self):
        c = self.case(0)
        c["skill"] = "../outside"
        self.bad(c, "unknown skill")

    def test_malformed_shapes_return_findings(self):
        for bundle in ([], {}, {"cases": []}, {"cases": [None]}, {"cases": [{}]}):
            with self.subTest(bundle=bundle):
                self.assertTrue(v.validate_bundle(bundle))


class PackageTests(unittest.TestCase):
    def test_package_schema_and_provenance(self):
        self.assertEqual(v.validate_package(ROOT), [])

    def clone(self):
        temporary = tempfile.TemporaryDirectory(prefix="creative-test-", dir=ROOT / "tests")
        self.addCleanup(temporary.cleanup)
        clone = Path(temporary.name) / "package"
        shutil.copytree(ROOT, clone, ignore=shutil.ignore_patterns("tests", "fixtures", "__pycache__"))
        return clone

    def test_role_registry_must_be_array(self):
        root = self.clone()
        (root / "roles.json").write_text("{}")
        self.assertIn("must be an array", v.validate_package(root)[0])

    def test_missing_skill_fails_package_validation(self):
        root = self.clone()
        shutil.rmtree(root / "skills" / (v.PREFIX + "asset-production"))
        self.assertIn("missing skill directory", v.validate_package(root)[0])

    def test_package_requires_original_authorship_declaration(self):
        root = self.clone()
        path = root / "skills" / (v.PREFIX + "asset-production") / "source.json"
        meta = json.loads(path.read_text())
        meta["authored"] = False
        path.write_text(json.dumps(meta))
        self.assertIn("original authorship", v.validate_package(root)[0])

    def test_integrator_can_detect_reserved_skill_collision(self):
        self.assertIn("collides", v.validate_package(ROOT, {v.PREFIX + "asset-production"})[0])

    def test_cli_valid_bundle_exits_zero(self):
        result = subprocess.run([sys.executable, str(ROOT / "validate.py"), "--fixture",
                                 str(ROOT / "fixtures" / "valid-workflows.json")],
                                capture_output=True, text=True, check=False)
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertTrue(json.loads(result.stdout)["ok"])

    def test_cli_invalid_bundle_exits_one_with_twelve_findings(self):
        result = subprocess.run([sys.executable, str(ROOT / "validate.py"), "--fixture",
                                 str(ROOT / "fixtures" / "invalid-workflows.json")],
                                capture_output=True, text=True, check=False)
        self.assertEqual(result.returncode, 1, result.stderr + result.stdout)
        self.assertEqual(len(json.loads(result.stdout)["issues"]), 12)


if __name__ == "__main__":
    unittest.main(verbosity=2)
