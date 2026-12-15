#!/usr/bin/env python3
"""Offline package checks and synthetic release-decision examples. No store clients."""

from copy import deepcopy
from datetime import date
import json
from pathlib import Path
import re
import unittest
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parents[1]
FIXTURES = json.loads((ROOT / "tests/fixtures/releases.json").read_text())
ROLES = {
    "google-play-publisher-agent": ("Google Play Publisher Agent", "play-"),
    "app-store-publisher-agent": ("App Store Publisher Agent", "ios-"),
}
TARGET = {"store", "account", "app", "platform", "build", "digest", "track",
          "audience", "territories", "metadata", "timing", "exposure", "percent"}
TRACKS = {"play": {"internal", "closed", "open", "production"},
          "apple": {"testflight-internal", "testflight-external", "app-store"}}
PUBLIC = {"production", "open", "app-store"}


def assess(record, action):
    """Return the first reason to hold a synthetic scenario. Never performs the action."""
    t = record.get("target", {})
    c = record.get("checks", {})
    a = record.get("approval") or {}
    if (set(t) != TARGET or not all(t[k] for k in TARGET - {"percent"})
            or not re.fullmatch("[a-f0-9]{64}", t["digest"])
            or t["track"] not in TRACKS.get(t["store"], set())):
        return "target"
    if (a.get("decision") != "approved" or not a.get("reviewer")
            or a.get("target") != t or not isinstance(a.get("actions"), list)
            or action not in a["actions"]):
        return "approval"
    play = t["store"] == "play"
    public = t["track"] in PUBLIC
    if action not in {"upload", "distribute", "submit", "release", "expand", "pause", "resume"}:
        return "unsupported"
    if (action == "distribute" and public) or (action in {"submit", "release", "expand", "pause", "resume"} and not public):
        return "destination"
    if play:
        if c.get("access") not in ({"production"} if t["track"] == "production" else {"testing", "production"}):
            return "access"
    elif c.get("access") not in ({"app-manager", "admin", "account-holder", "developer"} if action == "upload"
                                 else {"app-manager", "admin", "account-holder"}):
        return "access"
    if action == "pause":
        if c.get("currentState") != ("staged" if play else "phased"):
            return "state"
        if not play and not 0 <= c.get("daysPaused", 30) < 30:
            return "pause-limit"
        return "ready"
    if c.get("signature") != "matched":
        return "signature"
    if c.get("qa") != "pass" or c.get("qaDigest") != t["digest"]:
        return "qa"
    if action != "upload" and c.get("processed") is not True:
        return "processing"
    if public and c.get("privacy") != "cleared":
        return "privacy"
    if play:
        if t["track"] == "production" and c.get("productionAccess") is not True:
            return "eligibility"
        if t["track"] == "production" and c.get("firstLaunch") is not False:
            if t["timing"] == "managed" or t["exposure"] == "staged":
                return "first-launch"
        if t["exposure"] == "staged":
            if type(t["percent"]) is not int or not 0 < t["percent"] < 100:
                return "percentage"
        if action == "expand" and (c.get("currentState") != "staged"
                or t["exposure"] != "staged" or not 0 < c.get("currentPercent", 0) < t["percent"]):
            return "percentage"
    else:
        if c.get("internalOnly") is not False and t["track"] != "testflight-internal":
            return "internal-only"
        if action == "upload" and c.get("autoDistribute") and "distribute" not in a["actions"]:
            return "automatic-beta"
        if action != "upload" and c.get("export") != "cleared":
            return "export"
        if t["track"] == "testflight-external" and action == "distribute" and c.get("betaReview") not in {"approved", "not-required"}:
            return "beta-review"
        if t["exposure"] == "phased" and (c.get("firstLaunch") is not False or t["audience"] != "eligible-users"):
            return "phasing"
        if action == "expand":
            return "unsupported"
        if action == "release" and (t["timing"] != "manual" or c.get("currentState") != "pending-developer-release"):
            return "state"
    if action == "submit":
        if c.get("review") != "draft":
            return "review-state"
        if t["timing"] not in ({"managed"} if play else {"manual"}) and "release" not in a["actions"]:
            return "automatic-publication"
    if action in {"release", "expand", "resume"} and c.get("review") != "accepted":
        return "review"
    if action == "resume" and c.get("currentState") != ("halted" if play else "paused"):
        return "state"
    if action in {"expand", "resume"} and (c.get("health") != "stable" or c.get("sampleAdequate") is not True):
        return "health"
    return "ready"


def scenario(platform, actions, **target):
    """Simulate an owner choosing a different initial target. No real authorization."""
    record = deepcopy(FIXTURES[platform])
    record["target"].update(target)
    record["approval"]["target"] = deepcopy(record["target"])
    record["approval"]["actions"] = actions
    return record


class PackTests(unittest.TestCase):
    def test_role_and_source_contract(self):
        roles = json.loads((ROOT / "roles.json").read_text())
        self.assertEqual(len(roles), 2)
        self.assertEqual({r["id"] for r in roles}, set(ROLES))
        assigned = set()
        for role in roles:
            name, prefix = ROLES[role["id"]]
            self.assertEqual(set(role), {"id", "name", "description", "group", "steps", "handoff", "skills"})
            self.assertEqual((role["name"], role["group"]), (name, "Publishing"))
            self.assertTrue(role["handoff"] and role["description"])
            self.assertTrue(isinstance(role["steps"], list) and len(role["steps"]) >= 3)
            self.assertTrue(all(isinstance(s, str) and s.strip() for s in role["steps"]))
            self.assertGreaterEqual(len(role["skills"]), 3)
            for skill in role["skills"]:
                self.assertRegex(skill, "^" + prefix + "[a-z0-9]+(?:-[a-z0-9]+)*$")
                self.assertNotIn(skill, assigned)
                assigned.add(skill)
                path = ROOT / "skills" / skill
                self.assertEqual({p.name for p in path.iterdir()}, {"SKILL.md", "source.json"})
                self.assertFalse(path.is_symlink() or any(p.is_symlink() for p in path.iterdir()))
                md = (path / "SKILL.md").read_text()
                meta = json.loads((path / "source.json").read_text())
                self.assertEqual(set(meta), {"title", "sourceUrl", "license", "authored", "reviewedAt"})
                self.assertIs(meta["authored"], True)
                self.assertEqual(meta["license"], "MIT")
                date.fromisoformat(meta["reviewedAt"])
                self.assertTrue(md.startswith("---\nname: " + skill + "\ndescription: "))
                self.assertIn("# " + meta["title"] + "\n", md)
                for heading in ["Tools and inputs", "Workflow", "Approval and failure handling", "Evidence", "Official references"]:
                    self.assertIn("## " + heading + "\n", md)
                self.assertIn("explicit", md.lower())
                self.assertIn("public", md.lower())
                urls = re.findall(r"\]\((https?://[^)]+)\)", md)
                self.assertEqual(meta["sourceUrl"], urls[0])
                self.assertGreaterEqual(len(urls), 2)
                for url in urls:
                    parts = urlsplit(url)
                    self.assertEqual(parts.scheme, "https")
                    self.assertIn(parts.netloc, {"support.google.com", "developer.android.com", "developer.apple.com", "github.com"})
                    if parts.netloc == "github.com":
                        self.assertEqual(parts.path, "/google/bundletool")
        self.assertEqual(assigned, {p.name for p in (ROOT / "skills").iterdir()})

    def test_explicit_approval_and_target_drift(self):
        for store in FIXTURES:
            candidate = scenario(store, ["submit"])
            candidate["checks"]["review"] = "draft"
            self.assertEqual(assess(candidate, "submit"), "ready")
            for key in TARGET:
                with self.subTest(store=store, changed=key):
                    drift = deepcopy(candidate)
                    drift["approval"]["target"][key] = "different"
                    self.assertEqual(assess(drift, "submit"), "approval")
            for approval in [None, {}, {"decision": "approved"}, dict(candidate["approval"], actions=["upload"])]:
                self.assertEqual(assess(dict(candidate, approval=approval), "submit"), "approval")

    def test_preflight_and_review_failures(self):
        for store in FIXTURES:
            for key, value, expected in [
                ("signature", "wrong", "signature"), ("qa", "failed", "qa"),
                ("qaDigest", "c" * 64, "qa"), ("privacy", "unknown", "privacy"),
                ("processed", False, "processing"), ("access", "viewer", "access"),
                ("review", "rejected", "review")]:
                with self.subTest(store=store, field=key):
                    candidate = scenario(store, ["release"])
                    candidate["checks"][key] = value
                    self.assertEqual(assess(candidate, "release"), expected)

    def test_play_first_launch_and_automatic_publication(self):
        r = scenario("play", ["submit"])
        r["checks"].update(firstLaunch=True, review="draft")
        self.assertEqual(assess(r, "submit"), "first-launch")
        r = scenario("play", ["submit"], timing="automatic", exposure="full", percent=100)
        r["checks"].update(firstLaunch=True, review="draft")
        self.assertEqual(assess(r, "submit"), "automatic-publication")
        r["approval"]["actions"].append("release")
        self.assertEqual(assess(r, "submit"), "ready")
        r["checks"]["productionAccess"] = False
        self.assertEqual(assess(r, "submit"), "eligibility")

    def test_play_closed_test_cannot_authorize_production(self):
        r = scenario("play", ["distribute"], track="closed", audience="qa-ring", exposure="group", percent=None, timing="test")
        r["checks"].update(access="testing", productionAccess=False)
        self.assertEqual(assess(r, "distribute"), "ready")
        r["target"]["track"] = "production"
        self.assertEqual(assess(r, "distribute"), "approval")

    def test_play_rollout_advance_or_halt(self):
        r = scenario("play", ["expand", "pause"])
        self.assertEqual(assess(r, "expand"), "ready")
        r["checks"]["currentPercent"] = 20
        self.assertEqual(assess(r, "expand"), "percentage")
        r["checks"].update(currentPercent=5, sampleAdequate=False)
        self.assertEqual(assess(r, "expand"), "health")
        r["checks"].update(sampleAdequate=True, health="regression")
        self.assertEqual(assess(r, "expand"), "health")
        self.assertEqual(assess(r, "pause"), "ready")

    def test_testflight_internal_and_external(self):
        r = scenario("apple", ["upload"], track="testflight-internal", audience="team-group", exposure="group")
        r["checks"].update(internalOnly=True, autoDistribute=True, access="developer", processed=False)
        self.assertEqual(assess(r, "upload"), "automatic-beta")
        r["approval"]["actions"].append("distribute")
        self.assertEqual(assess(r, "upload"), "ready")
        r = scenario("apple", ["distribute"], track="testflight-external", audience="pilot-group", exposure="group")
        r["checks"].update(internalOnly=True, betaReview="waiting")
        self.assertEqual(assess(r, "distribute"), "internal-only")
        r["checks"]["internalOnly"] = False
        self.assertEqual(assess(r, "distribute"), "beta-review")
        r["checks"]["betaReview"] = "approved"
        self.assertEqual(assess(r, "distribute"), "ready")
        r["checks"]["export"] = "unknown"
        self.assertEqual(assess(r, "distribute"), "export")

    def test_apple_submission_does_not_authorize_automatic_release(self):
        r = scenario("apple", ["submit"], timing="automatic")
        r["checks"].update(review="draft", access="developer")
        self.assertEqual(assess(r, "submit"), "access")
        r["checks"]["access"] = "app-manager"
        self.assertEqual(assess(r, "submit"), "automatic-publication")
        r["approval"]["actions"].append("release")
        self.assertEqual(assess(r, "submit"), "ready")
        r["checks"]["review"] = "in-review"
        self.assertEqual(assess(r, "submit"), "review-state")

    def test_phasing_and_recovery(self):
        r = scenario("apple", ["release", "pause"])
        self.assertEqual(assess(r, "release"), "ready")
        r["checks"]["firstLaunch"] = True
        self.assertEqual(assess(r, "release"), "phasing")
        r["checks"].update(firstLaunch=False, currentState="phased", daysPaused=29)
        self.assertEqual(assess(r, "pause"), "ready")
        r["checks"]["daysPaused"] = 30
        self.assertEqual(assess(r, "pause"), "pause-limit")
        r = scenario("apple", ["release"], audience="private-cohort")
        self.assertEqual(assess(r, "release"), "phasing")
        r = scenario("apple", ["revert"])
        self.assertEqual(assess(r, "revert"), "unsupported")


if __name__ == "__main__":
    unittest.main(verbosity=2)
