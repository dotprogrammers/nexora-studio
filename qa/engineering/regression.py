"""Regression probes for the independent validators. No code from an archive is run."""
import copy
import stat
import warnings
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo

from contract import (SAMPLE_DIGEST, archive, decode, encoded, has_event_cycle, normalize,
                      planner, require, sha, waves)
from fixture_generator import build, seal, write
from scenarios import invalid_inputs, valid_inputs


def run():
    counts = {"valid": 0, "invalid": 0, "planner_rejections": 0, "zip_rejections": 0}

    def reject(group, name, operation):
        try:
            operation()
        except ValueError:
            counts[group] += 1
        else:
            raise ValueError("accepted invalid regression: " + name)

    def good_result(spec):
        return {"spec": spec, "digest": sha(encoded(spec)), "waves": waves(spec["services"]),
                "warnings": ["Check event cycle and custom implementation."],
                "checks": [{"id": "verify", "title": "Review", "detail": "Test contract.",
                            "service": spec["services"][0]["id"]}]}

    designs = dict(valid_inputs())
    for name, raw in designs.items():
        spec = normalize(raw)
        require(normalize(spec) == spec, "normalization not idempotent")
        planner(raw, good_result(spec))
        counts["valid"] += 1
    sample = normalize(designs["fieldwork"])
    require(sha(encoded(sample)) == SAMPLE_DIGEST, "published digest drift")
    require(waves(sample["services"]) == [["identity", "reporting"], ["observations", "media"],
                                          ["synchronization"], ["field-gateway"]], "wrong fieldwork waves")
    graph = normalize(designs["forty"])
    require(len(graph["targets"]) == 12 and len(graph["events"]) == 100 and
            waves(graph["services"]) == [["component-%02d" % (5 * i + j) for j in range(4, -1, -1)]
                                         for i in range(8)], "wrong frontier in reversed graph")
    require(has_event_cycle(normalize(designs["event-loop"])) and not has_event_cycle(sample), "event loop distinction")
    for name, raw in invalid_inputs():
        reject("invalid", name, lambda: normalize(decode(raw)))
    for name, mutate in (
        ("wrong digest", lambda p: p.update(digest="0" * 64)),
        ("missing normalized key", lambda p: p["spec"]["services"][0].pop("store")),
        ("reordered input", lambda p: p["spec"]["services"].reverse()),
        ("bad warning", lambda p: p.update(warnings=["<b>bad</b>"])),
        ("wrong service", lambda p: p["checks"][0].update(service="absent")),
        ("empty title", lambda p: p["checks"][0].update(title=" ")),
        ("missing check key", lambda p: p["checks"][0].pop("detail")),
        ("extra result field", lambda p: p.update(approved=True)),
        ("lost service", lambda p: p["waves"][0].pop()),
        ("early build", lambda p: p["waves"].reverse()),
        ("duplicate", lambda p: p["waves"][0].append("identity")),
        ("missing warning", lambda p: p.update(warnings=[])),
    ):
        raw = designs["event-loop"] if name == "missing warning" else sample
        result = copy.deepcopy(good_result(normalize(raw)))
        mutate(result)
        reject("planner_rejections", name, lambda: planner(raw, result))
    with TemporaryDirectory(prefix="studio-qa-regression-") as temp:
        spec = normalize(designs["custom"])
        spec["services"][1]["dependsOn"] = []  # independent supported and design-only branches
        for index, (name, mutate) in enumerate((
            ("parent", lambda d, m: d.update({"../outside": b"x"})),
            ("absolute", lambda d, m: d.update({"/outside": b"x"})),
            ("drive", lambda d, m: d.update({"C:/name": b"x"})),
            ("backslash", lambda d, m: d.update({"a\\name": b"x"})),
            ("device", lambda d, m: d.update({"a/COM2.txt": b"x"})),
            ("trailing dot", lambda d, m: d.update({"a/test.": b"x"})),
            ("case collision", lambda d, m: d.update({"readme.md": b"x"})),
            ("file as parent", lambda d, m: d.update({"README.md/extra": b"x"})),
            ("missing README", lambda d, m: d.pop("services/telemetry/README.md")),
            ("wrong stack", lambda d, m: m["services"][1].update(stack="ruby")),
            ("missing code", lambda d, m: d.pop("services/receiver/example.py")),
            ("unsupported starter", lambda d, m: m["services"][0].update(mode="starter")),
            ("unmarked design", lambda d, m: d.update({"services/telemetry/README.md": b"Ready"})),
            ("substituted stack", lambda d, m: d.update({"services/telemetry/example.py": b"marker"})),
            ("wrong event review", lambda d, m: d.update({"events.json": encoded(
                {"mode": "design-only", "edges": [], "cycleReviewRequired": True})})),
            ("wrong compose dependency", lambda d, m: d.update({"compose.json": encoded(
                {"services": {"receiver": {"depends_on": ["telemetry"]}}})})),
            ("wrong service count", lambda d, m: m["services"].pop()),
            ("wrong manifest digest", lambda d, m: m.update(digest="f" * 64)),
            ("wrong spec", lambda d, m: d.update({"blueprint.json": encoded(sample)})),
            ("invalid waves", lambda d, m: m.update(waves=[["telemetry"], ["receiver"]])),
            ("supported service demoted", lambda d, m: (
                d.pop("services/receiver/example.py"),
                d.update({"services/receiver/README.md": b"design-only"}),
                m["services"][1].update(mode="design-only"))),
            ("tampered hash", None), ("unlisted file", None), ("symlink", None), ("duplicate entry", None),
        )):
            path = Path(temp) / ("%d.zip" % index)
            files = build(spec)
            manifest = decode(files["manifest.json"])
            if mutate:
                mutate(files, manifest)
                seal(files, manifest)  # Do not let a stale hash mask the actual regression.
            if name == "tampered hash":
                files["README.md"] = b"changed"
            if name == "unlisted file":
                files["extra.md"] = b"unlisted"
            write(path, files)
            if name in ("duplicate entry", "symlink"):
                with ZipFile(path, "a") as z, warnings.catch_warnings():
                    warnings.simplefilter("ignore", UserWarning)
                    entry = ZipInfo("README.md" if name == "duplicate entry" else "link")
                    if name == "symlink":
                        entry.external_attr = (stat.S_IFLNK | 0o777) << 16
                    z.writestr(entry, b"README.md")
            reject("zip_rejections", name, lambda: archive(spec, path))
    return counts
