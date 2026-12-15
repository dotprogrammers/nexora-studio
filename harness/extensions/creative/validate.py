#!/usr/bin/env python3
"""Offline metadata checks only: no network, uploads, accounts, or media execution."""
import argparse
from datetime import date, datetime, timezone
from decimal import Decimal
import json
import math
from pathlib import Path
import re
import sys
from urllib.parse import parse_qs, urlparse
from zoneinfo import ZoneInfo

PREFIX = "studio-creative-"
EXPECTED_ROLES = {
    "graphic-designer-agent": "Creative",
    "social-media-marketing-agent": "Growth",
    "content-creator-agent": "Creative",
    "content-planner-agent": "Growth",
}
KINDS = (
    "asset-production", "store-graphics", "rights-accessibility",
    "social-campaign-brief", "campaign-measurement", "creative-experiments",
    "editorial-package", "video-production", "social-repurposing",
    "content-strategy", "editorial-calendar", "content-audit",
)


class Invalid(ValueError):
    pass


def need(condition, message):
    if not condition:
        raise Invalid(message)


def text(value):
    return isinstance(value, str) and bool(value.strip())


def number(value, minimum=0):
    return type(value) in (int, float) and math.isfinite(value) and value >= minimum


def unique(values, label):
    need(len(values) == len(set(values)), label + " must be unique")


def aware(value, zone=None):
    parsed = datetime.fromisoformat(value)
    need(parsed.tzinfo is not None, "timestamp needs explicit UTC offset")
    if zone:
        local = parsed.astimezone(ZoneInfo(zone))
        need(local.replace(tzinfo=None) == parsed.replace(tzinfo=None)
             and local.utcoffset() == parsed.utcoffset(),
             "timestamp/offset is not valid in named timezone")
    return parsed.astimezone(timezone.utc)


def validate_package(root, reserved_ids=()):
    """Check this isolated package; optional IDs allow the integrator to detect collisions."""
    root = Path(root)
    issues = []
    try:
        roles = json.loads((root / "roles.json").read_text())
        need(isinstance(roles, list), "roles.json must be an array")
        need(len(roles) == 4, "extension must contain its four assigned roles")
        need(all(isinstance(role, dict) for role in roles), "roles must be objects")
        ids = [role["id"] for role in roles]
        unique(ids, "role IDs")
        need(set(ids) == set(EXPECTED_ROLES), "unexpected or missing assigned role")
        need(not set(ids) & set(reserved_ids), "role ID collides with reserved registry")
        linked = []
        for role in roles:
            rid = role["id"]
            need(set(role) == {"id", "name", "group", "description", "steps", "handoff", "skills"},
                 rid + ": incorrect role fields")
            need(re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", rid), "invalid role ID")
            need(text(role["name"]) and role["name"].endswith(" Agent"), "role name must end in Agent")
            need(role["group"] == EXPECTED_ROLES[rid], "incorrect department")
            need(text(role["description"]) and text(role["handoff"]), "missing role purpose/handoff")
            need(isinstance(role["steps"], list) and len(role["steps"]) >= 3
                 and all(text(s) for s in role["steps"]), "role needs actionable steps")
            need(isinstance(role["skills"], list) and len(role["skills"]) >= 3, "role needs three skills")
            unique(role["skills"], "role skill IDs")
            linked.extend(role["skills"])
        unique(linked, "extension skill IDs")
        need(set(linked) == {PREFIX + k for k in KINDS}, "missing/unexpected workflow skill")
        need(not set(linked) & set(reserved_ids), "skill ID collides with reserved registry")
        present = {p.name for p in (root / "skills").iterdir() if p.is_dir()}
        need(present == set(linked), "unreferenced or missing skill directory")
        for sid in linked:
            need(re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", sid) and len(sid) < 64, "invalid skill ID")
            folder = root / "skills" / sid
            need(folder.resolve().is_relative_to(root.resolve()), "skill escapes package")
            body = (folder / "SKILL.md").read_text()
            need(body.startswith("---\n") and "\n---\n" in body[4:], "missing skill frontmatter")
            header = body.split("---", 2)[1]
            need("name: " + sid in header and "description:" in header, "frontmatter identity mismatch")
            meta = json.loads((folder / "source.json").read_text())
            need(isinstance(meta, dict), "source metadata must be object")
            need(set(meta) == {"title", "sourceUrl", "license", "authored", "reviewedAt"},
                 "incorrect source metadata fields")
            need(text(meta["title"]) and meta["authored"] is True, "missing original authorship")
            need(meta["license"] == "MIT", "unexpected authored-guidance license")
            url = urlparse(meta["sourceUrl"])
            need(url.scheme == "https" and url.hostname in {
                "support.google.com", "developer.apple.com", "www.w3.org",
                "creativecommons.org", "docs.github.com", "developers.google.com", "docs.python.org"
            }, "source must be an official HTTPS reference")
            need(meta["sourceUrl"] in body, "primary source must be discoverable in skill")
            date.fromisoformat(meta["reviewedAt"])
    except (Invalid, ValueError, KeyError, TypeError, OSError, AttributeError) as exc:
        issues.append(str(exc))
    return issues


def metrics(rows):
    """Click-only model; callers must reconcile other conversion models separately."""
    need(isinstance(rows, list) and bool(rows), "measurement rows required")
    unique([r["rowId"] for r in rows], "export row IDs")
    need(len({r["currency"] for r in rows}) == 1, "mixed currency")
    need(len({(r["windowStart"], r["windowEnd"], r["attribution"]) for r in rows}) == 1,
         "incomparable reporting windows/attribution")
    for row in rows:
        need(all(number(row[k]) for k in ("spend", "impressions", "clicks", "conversions")),
             "counts and spend must be finite nonnegative numbers")
        need(all(type(row[k]) is int for k in ("impressions", "clicks", "conversions")),
             "counts must be integers")
        need(row["conversions"] <= row["clicks"], "click-only conversions exceed clicks")
        need(aware(row["windowStart"]) < aware(row["windowEnd"]), "invalid measurement window")
    spend = sum(Decimal(str(r["spend"])) for r in rows)
    impressions = sum(r["impressions"] for r in rows)
    clicks = sum(r["clicks"] for r in rows)
    conversions = sum(r["conversions"] for r in rows)
    return {
        "ctr": clicks / impressions if impressions else None,
        "cpc": float(spend / clicks) if clicks else None,
        "conversionRate": conversions / clicks if clicks else None,
        "cpa": float(spend / conversions) if conversions else None,
    }


def validate_payload(kind, p):
    need(isinstance(p, dict), "payload must be an object")
    if kind == "asset-production":
        need(p["editableMaster"] is True and p["safeAreaReviewed"] is True, "master/safe-area review missing")
        need(bool(p["exports"]), "exports required")
        unique([a["id"] for a in p["exports"]], "asset IDs")
        for a in p["exports"]:
            need(type(a["width"]) is int and type(a["height"]) is int
                 and a["width"] > 0 and a["height"] > 0, "asset dimensions invalid")
            need((a["width"], a["height"]) == (a["specWidth"], a["specHeight"]), "export does not meet specification")
            need(a["format"] in ("png", "jpeg", "svg") and a["colorSpace"] == "sRGB", "unsupported web delivery profile")
            need(a["rightsCleared"] is True and text(a["alt"]), "rights/alternative missing")
    elif kind == "store-graphics":
        need(p["alpha"] is False and p["format"] in ("png", "jpeg"), "store image transparency/format invalid")
        need(p["captureBuild"] == p["expectedBuild"] and text(p["locale"]), "capture build/locale mismatch")
        date.fromisoformat(p["specReviewedAt"])
        if p["store"] == "google-play":
            need(p["slot"] == "feature-graphic" and (p["width"], p["height"]) == (1024, 500),
                 "Google Play feature graphic must be 1024x500")
        elif p["store"] == "apple":
            need(p["slot"] == "screenshot" and text(p["deviceFamily"]), "Apple device family/slot missing")
            need([p["width"], p["height"]] in p["acceptedSizes"], "unsupported declared Apple device size")
        else:
            raise Invalid("unsupported store profile")
    elif kind == "rights-accessibility":
        need(bool(p["components"]), "rights components required")
        for c in p["components"]:
            need(text(c["source"]) and text(c["creator"]), "component provenance missing")
            license_id = c["license"]
            need(license_id in ("Original", "MIT", "CC0-1.0", "CC-BY-4.0", "CC-BY-SA-4.0",
                                "CC-BY-NC-4.0", "CC-BY-ND-4.0"), "unknown license requires rights review")
            need(not (p["commercial"] and "-NC-" in license_id), "noncommercial rights conflict")
            need(not (c["modified"] and "-ND-" in license_id), "adapted NoDerivatives material not cleared")
            if license_id.startswith("CC-BY"):
                need(text(c.get("attribution")), "CC attribution missing")
            if "-SA-" in license_id:
                need(c.get("shareAlikeReviewed") is True, "ShareAlike compatibility unresolved")
        for check in p["contrast"]:
            need(check["textClass"] in ("normal", "large"), "unknown contrast text class")
            need(number(check["ratio"]) and check["ratio"] >= (3 if check["textClass"] == "large" else 4.5),
                 "text contrast fails declared class")
        need(text(p["alt"]), "informative image needs alt text")
        need(not p["complexImage"] or text(p["longDescription"]), "complex image needs text equivalent")
    elif kind == "social-campaign-brief":
        u = urlparse(p["destination"])
        need(u.scheme == "https" and bool(u.hostname) and not u.username and not u.password, "invalid destination")
        query = parse_qs(u.query, keep_blank_values=True)
        need(all(len(query.get(k, [])) == 1 and text(query[k][0])
                 for k in ("utm_source", "utm_medium", "utm_campaign")), "UTM values missing or duplicate")
        need(not p["personalDataIncluded"] and not any(
            "@" in v or k.lower() in ("email", "user_id", "phone")
            for k, values in query.items() for v in values), "personal data in campaign URL")
        need(text(p["objective"]) and text(p["conversionDefinition"]), "campaign objective/conversion undefined")
        need(number(p["spendCap"]) and text(p["stopCondition"]), "campaign budget/stop condition missing")
    elif kind == "campaign-measurement":
        need(p["model"] == "click-only", "unsupported conversion model")
        metrics(p["rows"])
        need(text(p["snapshotAt"]) and text(p["freshnessNote"]), "snapshot/freshness evidence missing")
        aware(p["snapshotAt"])
    elif kind == "creative-experiments":
        variants = p["variants"]
        need(len(variants) >= 2, "experiment requires comparison variants")
        unique([v["id"] for v in variants], "variant IDs")
        need(all(number(v["allocation"]) and v["allocation"] > 0 and text(v["assetRevision"])
                 for v in variants), "variant allocation/revision missing")
        need(sum(Decimal(str(v["allocation"])) for v in variants) == 100, "allocation must total 100%")
        need(len(p["changedFactors"]) == 1, "comparison changes multiple factors")
        need(text(p["primaryMetric"]) and text(p["stopCondition"]) and text(p["sampleRationale"]),
             "metric/stopping/sample plan incomplete")
    elif kind == "editorial-package":
        need(text(p["audienceOutcome"]) and bool(p["claims"]) and bool(p["storyboard"]), "editorial packet incomplete")
        for c in p["claims"]:
            need(text(c["text"]) and (bool(c["sources"]) or c.get("held") is True),
                 "unsupported claim needs sources or explicit hold")
            need(not c.get("held") or p["readyForHandoff"] is False, "unresolved claim cannot be cleared")
        need(text(p["copyReviewer"]) and text(p["accessibilityPlan"]), "editorial review/accessibility missing")
    elif kind == "video-production":
        duration = p["duration"]
        need(number(duration, 0.001) and number(p["fps"], 1), "video duration/frame rate invalid")
        need(p["fps"] == p["sourceFps"] or text(p.get("frameRateConversion")), "unexplained frame-rate conversion")
        need(p["profile"] == "mp4-h264-aac", "unsupported declared review profile")
        need(not p["speech"] or (text(p["transcript"]) and bool(p["captions"])), "speech captions/transcript missing")
        need(not p["essentialVisualInformation"] or p["audioDescription"] == "provided",
             "essential visual information needs agreed description")
        end = 0
        for cue in p["captions"]:
            need(number(cue["start"]) and number(cue["end"]) and
                 end <= cue["start"] < cue["end"] <= duration and text(cue["text"]),
                 "caption cue overlaps, is empty, or exceeds duration")
            end = cue["end"]
    elif kind == "social-repurposing":
        need(p["sourceRevision"] == p["approvedSourceRevision"] and bool(p["derivatives"]), "source revision not approved")
        unique([d["id"] for d in p["derivatives"]], "derivative IDs")
        for d in p["derivatives"]:
            need(d["sourceRevision"] == p["sourceRevision"], "stale derivative")
            need(d["meaningPreserved"] is True and text(d["sourceLocator"]), "derivative loses context/source")
            need(text(d["channel"]) and text(d["alt"]) and d["rightsCleared"] is True, "derivative handoff incomplete")
    elif kind == "content-strategy":
        need(bool(p["pillars"]) and number(p["capacity"]), "strategy/capacity missing")
        need(sum(x["effort"] for x in p["pillars"]) <= p["capacity"], "strategy exceeds capacity")
        for pillar in p["pillars"]:
            need(number(pillar["effort"]) and text(pillar["audienceOutcome"]) and text(pillar["metric"]), "pillar incomplete")
            need(pillar["basis"] in ("observed", "hypothesis"), "unknown evidence classification")
            need(bool(pillar["sources"]) if pillar["basis"] == "observed" else text(pillar["researchNext"]),
                 "observed need lacks evidence or hypothesis lacks next research step")
    elif kind == "editorial-calendar":
        items = p["items"]
        need(bool(items), "calendar items required")
        unique([i["id"] for i in items], "calendar item IDs")
        by_id = {i["id"]: i for i in items}
        visiting, visited, load = set(), set(), {}
        def visit(item_id):
            need(item_id in by_id, "unknown calendar dependency")
            need(item_id not in visiting, "calendar dependency cycle")
            if item_id in visited:
                return
            visiting.add(item_id)
            item = by_id[item_id]
            publish = aware(item["publishAt"], item["timezone"])
            review = aware(item["reviewAt"], item["timezone"])
            ready = aware(item["readyAt"], item["timezone"])
            need(ready <= review <= publish, "production/review occurs after publication")
            need(text(item["owner"]) and text(item["reviewer"]), "calendar owner/reviewer missing")
            need(item["owner"] in p["dailyCapacity"], "owner capacity missing")
            cap = p["dailyCapacity"][item["owner"]]
            need(type(cap) is int and cap > 0, "daily capacity must be a positive integer")
            key = (item["owner"], datetime.fromisoformat(item["publishAt"]).date())
            load[key] = load.get(key, 0) + 1
            need(load[key] <= cap, "owner daily capacity exceeded")
            for dep in item["dependsOn"]:
                visit(dep)
                need(aware(by_id[dep]["readyAt"]) <= review, "dependency arrives after review")
            visiting.remove(item_id)
            visited.add(item_id)
        for item_id in by_id:
            visit(item_id)
    elif kind == "content-audit":
        items = p["items"]
        need(bool(items), "audit inventory required")
        unique([i["id"] for i in items], "inventory IDs")
        ids = {i["id"] for i in items}
        for item in items:
            need(text(item["owner"]) and bool(item["evidence"]), "audit owner/evidence missing")
            need(item["disposition"] in ("retain", "refresh", "consolidate", "retire", "needs-review"), "unknown disposition")
            if item["rights"] != "cleared":
                need(item["disposition"] == "needs-review", "unknown rights need review")
            if item["disposition"] == "consolidate":
                need(item["canonicalId"] in ids and item["canonicalId"] != item["id"], "invalid consolidation target")
    else:
        raise Invalid("unknown workflow skill")


def validate_bundle(bundle):
    issues = []
    if not isinstance(bundle, dict) or not isinstance(bundle.get("cases"), list) or not bundle["cases"]:
        return ["fixture bundle needs a nonempty cases array"]
    seen = set()
    for index, case in enumerate(bundle["cases"]):
        label = "case " + str(index)
        try:
            need(isinstance(case, dict), "case must be object")
            label = case["artifactId"]
            need(text(label) and label not in seen, "artifact ID missing or duplicate")
            seen.add(label)
            need(case["synthetic"] is True, "only synthetic fixtures are supported")
            need(case["connectedOperation"] is False, "connected operations are forbidden")
            need(type(case["revision"]) is int and case["revision"] > 0, "revision must be positive integer")
            sid = case["skill"]
            need(sid in {PREFIX + k for k in KINDS}, "unknown skill")
            need(case["status"] in ("draft", "held", "approved-for-handoff"), "unsupported review state")
            if case["status"] == "approved-for-handoff":
                approval = case["approval"]
                need(approval["revision"] == case["revision"] and text(approval["reviewer"])
                     and approval["destination"] == case["destination"], "approval scope/revision mismatch")
            validate_payload(sid[len(PREFIX):], case["payload"])
        except (Invalid, ValueError, TypeError, KeyError, AttributeError) as exc:
            issues.append(str(label) + ": " + str(exc))
    return issues


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--package", type=Path, default=Path(__file__).resolve().parent)
    parser.add_argument("--fixture", type=Path)
    args = parser.parse_args(argv)
    issues = validate_package(args.package)
    if args.fixture:
        try:
            issues.extend(validate_bundle(json.loads(args.fixture.read_text())))
        except (OSError, ValueError) as exc:
            issues.append("fixture: " + str(exc))
    print(json.dumps({"ok": not issues, "issues": issues}, indent=2))
    return 1 if issues else 0


if __name__ == "__main__":
    sys.exit(main())
