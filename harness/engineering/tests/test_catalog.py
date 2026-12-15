"""Synthetic metadata and sample contract tests. No source, build or network execution."""

from copy import deepcopy
import hashlib
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import catalog_review as cr


class CatalogTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog = cr.read(ROOT / "catalog.json")
        cls.index = cr.read(ROOT / "skills.json")
        cls.book = cr.read(ROOT / "sources.json")
        cls.agents = {a["id"] for a in cr.read(ROOT.parent / "pack/registry.json")["agents"]}

    def test_review_only_and_coverage(self):
        stats = cr.validate()
        self.assertEqual(stats["scope"], "planning-only")
        self.assertGreaterEqual(stats["checks"], 2 * (stats["stacks"] + stats["targets"]))
        families = {row["family"] for row in self.catalog["stacks"]}
        self.assertTrue({"Backend", "Frontend", "Full-stack", "Mobile", "Desktop", "Data",
                         "Infrastructure", "Systems", "Embedded", "Legacy"} <= families)
        targets = {row["family"] for row in self.catalog["targets"]}
        self.assertTrue({"Server", "Desktop", "Mobile", "Web", "Container", "Cloud", "Architecture"} <= targets)

    def test_shared_fieldwork_sample(self):
        data = cr.read(ROOT.parents[1] / "web/public/examples/fieldwork-blueprint.json")
        raw = json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        self.assertEqual(hashlib.sha256(raw).hexdigest(),
                         "678153751a45d16ba19ae59d112ff41f143b0afc320d8d31e76797936e57d503")
        for section, keys in (("targets", data["targets"]), ("stacks", [s["stack"] for s in data["services"]])):
            for key in keys:
                self.assertEqual(cr.review(self.catalog, section, key)["status"], "planning-reference")

    def test_lookup_cases(self):
        for case in cr.read(ROOT / "tests/fixtures/lookup.json"):
            with self.subTest(case=case):
                result = cr.review(self.catalog, case["list"], case["id"])
                self.assertEqual(set(result), {"status", "checks"})
                self.assertEqual(result["status"], case["expected"])
                self.assertEqual(bool(result["checks"]), result["status"] != "invalid")
                if result["status"] == "custom-implementation":
                    self.assertNotIn(case["id"], " ".join(result["checks"]).split())

    def test_extensible_without_automatic_runtime_claims(self):
        extra = deepcopy(self.catalog)
        extra["stacks"].append(dict(extra["stacks"][0], id="fixture-runtime", name="Synthetic runtime"))
        cr.catalog_sources(extra)
        result = cr.review(extra, "stacks", "fixture-runtime")
        self.assertEqual(result["status"], "planning-reference")
        result["checks"].clear()
        self.assertTrue(extra["stacks"][-1]["checks"])

    def test_duplicate_ids_and_required_identifiers(self):
        for section, keys in cr.CANONICAL.items():
            duplicate = deepcopy(self.catalog)
            duplicate[section].append(duplicate[section][0])
            with self.assertRaisesRegex(ValueError, "duplicate"):
                cr.catalog_sources(duplicate)
            for key in keys:
                without = deepcopy(self.catalog)
                without[section] = [r for r in without[section] if r["id"] != key]
                with self.assertRaisesRegex(ValueError, "canonical"):
                    cr.catalog_sources(without)

    def test_catalog_shape_and_non_executable_data(self):
        with self.assertRaises(ValueError):
            json.loads('{"id":"one","id":"two"}', object_pairs_hook=cr.unique_keys)
        for change in [{"commands": []}, {"starter": True}, {"tested": True}, {"id": "node/other"},
                       {"family": 7}, {"checks": ["single"]}, {"checks": ["a", "a"]},
                       {"checks": ["a", "$(invalid)"]}, {"checks": ["a", "<script>"]},
                       {"sources": ["file:///example"]}, {"sources": ["http://example.invalid"]},
                       {"sources": ["https://alias@example.invalid/doc"]},
                       {"sources": ["https://example.invalid/page?value=private"]}]:
            bad = deepcopy(self.catalog)
            bad["stacks"][0].update(change)
            with self.subTest(change=change), self.assertRaises(ValueError):
                cr.catalog_sources(bad)
        for change in [{"schema": "unsupported"}, {"targets": {}}, {"run": "example"}]:
            with self.assertRaises(ValueError):
                cr.catalog_sources(dict(self.catalog, **change))

    def test_unknown_agents_and_paths(self):
        for change in [{"agentIds": ["nonexistent-agent"]}, {"agentIds": []},
                       {"path": "../outside.md"}, {"path": "/absolute.md"}, {"exec": "example"}]:
            bad = deepcopy(self.index)
            bad["skills"][0].update(change)
            with self.subTest(change=change), self.assertRaises(ValueError):
                cr.skill_sources(bad, self.agents)
        keys = {s["id"] for s in self.index["skills"]}
        self.assertTrue({"engineering-" + k for k in ("service-boundaries", "api-contracts", "event-contracts",
                         "reliability-budgets", "distributed-transactions", "schema-migrations",
                         "multi-os-matrix", "service-operations")} <= keys)

    def test_missing_provenance(self):
        used = cr.catalog_sources(self.catalog) | cr.skill_sources(self.index, self.agents)
        with self.assertRaisesRegex(ValueError, "unreviewed"):
            cr.check_provenance(self.book, used | {"https://example.invalid/new-doc"})
        with self.assertRaisesRegex(ValueError, "orphaned"):
            cr.check_provenance(self.book, used - {next(iter(used))})
        book = deepcopy(self.book)
        book["sources"][next(iter(used))]["readableVersion"] = "https://example.invalid/other"
        with self.assertRaisesRegex(ValueError, "mirror"):
            cr.check_provenance(book, used)


if __name__ == "__main__":
    unittest.main(verbosity=2)
