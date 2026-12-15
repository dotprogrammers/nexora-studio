#!/usr/bin/env python3
"""Offline, evidence-first Riseup Labs Studio project exports. Python 3.9+."""
import argparse
import hashlib
import html
import json
import math
import os
from pathlib import Path
import re
import sys
import tempfile
from datetime import datetime, timezone

MAX_INPUT = 4 * 1024 * 1024
MAX_ITEMS = 120
MAX_OPERATIONS = 160
FILES = ("project-brief.pdf", "api-reference.pdf", "user-guide.pdf",
         "qa-security-compliance.pdf", "presentation.html", "narration.vtt", "manifest.json")
METHODS = ("get", "post", "put", "patch", "delete", "options", "head", "trace")
PATTERNS = [
    (r"-----BEGIN [^-\n]*PRIVATE KEY-----[\s\S]*?(?:-----END [^-\n]*PRIVATE KEY-----|$)", "[private key redacted]"),
    (r"\b(?:Bearer|Basic)\s+[A-Za-z0-9+/_.=\-]+", "[authorization redacted]"),
    (r"\b(?:sk-[A-Za-z0-9_\-]{8,}|gh[pousr]_[A-Za-z0-9_]{8,}|github_pat_[A-Za-z0-9_]+|AKIA[A-Z0-9]{16})\b", "[credential redacted]"),
    (r"\beyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\b", "[token redacted]"),
    (r"(?i)\b[\w.-]*(?:password|passwd|secret|token|api[_ -]?key|authorization|cookie|credential|private[_ -]?key)[\w.-]*\b[\"']?\s*[:=]\s*(?:\"[^\"]*\"|'[^']*'|[^\s,;}]+)", "[sensitive value redacted]"),
    (r"(?i)\b(?:https?|ftp|postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis)://[^\s<>\"']+", "[address omitted]"),
    (r"\b[A-Za-z0-9.!#$%&'*+/=?^_`{|}~\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b", "[email redacted]"),
    (r"(?<!\w)(?:\d{1,3}\.){3}\d{1,3}(?!\w)", "[IP address redacted]"),
    (r"(?<!\w)(?!(?:19|20)\d{2}-\d{2}-\d{2}(?:T|\b))\+?\d[\d ()\-]{8,}\d(?!\w)", "[number redacted]"),
    (r"\b[A-Fa-f0-9]{32,}\b", "[opaque identifier redacted]"),
    (r"\b(?=[A-Za-z0-9_+/=\-]{32,}\b)(?=[A-Za-z0-9_+/=\-]*[0-9])(?=[A-Za-z0-9_+/=\-]*[A-Za-z])[A-Za-z0-9_+/=\-]{32,}\b", "[opaque value redacted]"),
    (r"(?:/Users/|/home/|[A-Za-z]:\\Users\\)[^\s<>\"']+", "[local path omitted]"),
]


class ExportError(Exception):
    pass


class Cleaner:
    def __init__(self):
        self.redactions = 0
        self.truncations = 0

    def text(self, value, limit=1800):
        if value is None:
            return "Not supplied"
        if not isinstance(value, (str, int, float, bool)):
            return "Not supplied"
        text = str(value)
        # Drop control and bidirectional override characters, preserving line breaks.
        text = "".join(c for c in text if c in "\n\t" or (ord(c) >= 32 and ord(c) not in range(0x202A, 0x202F) and ord(c) not in range(0x2066, 0x206A)))
        for pattern, replacement in PATTERNS:
            text, n = re.subn(pattern, replacement, text)
            self.redactions += n
        if len(text) > limit:
            self.truncations += 1
            text = text[:limit] + " … [truncated]"
        return text.strip() or "Not supplied"


def strict_json(raw):
    def unique(pairs):
        obj = {}
        for key, value in pairs:
            if key in obj:
                raise ExportError("JSON contains duplicate object keys")
            obj[key] = value
        return obj
    def invalid_constant(_):
        raise ExportError("JSON must not contain NaN or Infinity")
    def integer(value):
        if len(value) > 256:
            raise ExportError("JSON numeric literals must not exceed 256 characters")
        return int(value)
    def decimal(value):
        if len(value) > 256:
            raise ExportError("JSON numeric literals must not exceed 256 characters")
        result = float(value)
        if not math.isfinite(result):
            raise ExportError("JSON numbers must be finite")
        return result
    try:
        data = json.loads(raw, object_pairs_hook=unique, parse_constant=invalid_constant,
                          parse_int=integer, parse_float=decimal)
    except (ValueError, UnicodeError, RecursionError) as exc:
        raise ExportError("Input must be valid UTF-8 JSON") from exc
    if not isinstance(data, dict):
        raise ExportError("Input JSON must be an object")
    for key in ("name", "brief", "stage"):
        if key in data and data[key] is not None and not isinstance(data[key], str):
            raise ExportError(key + " must be a string or null")
    for key in ("events", "tasks", "feedback"):
        if key in data and not isinstance(data[key], list):
            raise ExportError(key + " must be an array")
    for key in ("usage", "openapi"):
        if key in data and not isinstance(data[key], dict):
            raise ExportError(key + " must be an object")
    for key in ("events", "tasks"):
        if any(not isinstance(item, dict) for item in data.get(key, [])):
            raise ExportError(key + " items must be objects")
    return data


def resolve_local(value, spec):
    """Resolve local JSON pointers only. Never read files or make requests."""
    seen = set()
    while isinstance(value, dict) and "$ref" in value:
        ref = value.get("$ref")
        if not isinstance(ref, str) or not ref.startswith("#/") or ref in seen:
            return {}, "Unresolved/external/cyclic reference; not fetched"
        seen.add(ref)
        if len(seen) > 24:
            return {}, "Reference depth limit reached"
        target = spec
        try:
            for part in ref[2:].split("/"):
                target = target[part.replace("~1", "/").replace("~0", "~")]
        except (KeyError, TypeError):
            return {}, "Unresolved local reference"
        value = target
    return (value if isinstance(value, dict) else {}), ""


def schema_summary(schema, spec, clean):
    schema, gap = resolve_local(schema, spec)
    if gap:
        return gap
    typ = schema.get("type")
    if isinstance(typ, list):
        typ = "/".join(str(t) for t in typ if isinstance(t, str))
    if not typ:
        typ = "object" if isinstance(schema.get("properties"), dict) else "schema type not specified"
    out = [clean.text(typ, 100)]
    if schema.get("format"):
        out.append("format: " + clean.text(schema["format"], 60))
    if isinstance(schema.get("properties"), dict):
        keys = list(schema["properties"])
        out.append("fields: " + ", ".join(clean.text(k, 80) for k in keys[:16]))
        if len(keys) > 16:
            out.append("additional fields omitted: " + str(len(keys) - 16))
    if schema.get("type") == "array":
        item, item_gap = resolve_local(schema.get("items", {}), spec)
        out.append("items: " + (item_gap or clean.text(item.get("type", "type not specified"), 80)))
    required = schema.get("required")
    if isinstance(required, list):
        out.append("required: " + ", ".join(clean.text(x, 80) for x in required[:16]))
    for keyword in ("oneOf", "anyOf", "allOf"):
        if isinstance(schema.get(keyword), list):
            out.append(keyword + ": " + str(len(schema[keyword])) + " alternatives (not expanded)")
    return "; ".join(out)


def api_operations(spec, clean):
    operations, total = [], 0
    paths = spec.get("paths", {})
    if not isinstance(paths, dict):
        return [], 0
    for path, raw_item in paths.items():
        item, path_gap = resolve_local(raw_item, spec)
        if path_gap:
            if len(operations) < MAX_OPERATIONS:
                operations.append({"method": "REF", "path": clean.text(path, 250), "summary": path_gap,
                                   "parameters": [], "requests": [], "responses": [], "security": "Not resolved"})
            continue
        for method in METHODS:
            op = item.get(method)
            if not isinstance(op, dict):
                continue
            total += 1
            if len(operations) >= MAX_OPERATIONS:
                continue
            params = []
            # OpenAPI operation-level parameters override shared path parameters.
            merged = {}
            param_gaps = []
            for group in (item.get("parameters", []), op.get("parameters", [])):
                for raw in group if isinstance(group, list) else []:
                    p, gap = resolve_local(raw, spec)
                    if gap:
                        param_gaps.append(gap)
                        continue
                    merged[(str(p.get("name", "?")), str(p.get("in", "?")))] = p
            for p in list(merged.values())[:32]:
                params.append([clean.text(p.get("name"), 100), clean.text(p.get("in"), 50),
                               "Required" if p.get("required") is True else "Optional / unspecified",
                               schema_summary(p.get("schema", {}), spec, clean)])
            for gap in param_gaps[:4]:
                params.append(["Reference", "—", "—", gap])
            if len(merged) > 32:
                params.append(["Omitted", "—", "—", str(len(merged) - 32) + " parameters exceed display limit"])
            requests = []
            body, gap = resolve_local(op.get("requestBody", {}), spec)
            if gap:
                requests.append(["Reference", gap])
            content = body.get("content", {})
            for media, obj in list(content.items())[:8] if isinstance(content, dict) else []:
                requests.append([clean.text(media, 100), schema_summary(obj.get("schema", {}) if isinstance(obj, dict) else {}, spec, clean)])
            responses = []
            raw_responses = op.get("responses", {})
            for code, raw_response in list(raw_responses.items())[:16] if isinstance(raw_responses, dict) else []:
                resp, gap = resolve_local(raw_response, spec)
                details = [gap or clean.text(resp.get("description"), 400)]
                content = resp.get("content", {})
                for media, obj in list(content.items())[:4] if isinstance(content, dict) else []:
                    details.append(clean.text(media, 100) + ": " + schema_summary(obj.get("schema", {}) if isinstance(obj, dict) else {}, spec, clean))
                responses.append([clean.text(code, 20), " | ".join(details)])
            if isinstance(raw_responses, dict) and len(raw_responses) > 16:
                responses.append(["Omitted", str(len(raw_responses) - 16) + " response entries exceed display limit"])
            security = op.get("security", spec.get("security"))
            if security == []:
                auth = "Spec declares no security requirement for this operation; not runtime verified."
            elif isinstance(security, list) and security:
                names = []
                for requirement in security:
                    if isinstance(requirement, dict):
                        names.extend(clean.text(n, 100) for n in requirement)
                auth = "Declared alternatives: " + ", ".join(names[:12]) + ". Runtime enforcement not verified."
                if {} in security:
                    auth += " An empty alternative allows anonymous access in the specification."
            else:
                auth = "No security declaration supplied; runtime behavior unknown."
            operations.append({"method": method.upper(), "path": clean.text(path, 250),
                               "summary": clean.text(op.get("summary", op.get("description", "No operation description supplied")), 900),
                               "parameters": params, "requests": requests, "responses": responses, "security": auth})
    return operations, total


def build_model(data, clean):
    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    model = {"name": clean.text(data.get("name", "Untitled project"), 160),
             "brief": clean.text(data.get("brief"), 6000), "stage": clean.text(data.get("stage"), 100),
             "generated": now, "events": [], "tasks": [], "feedback": [], "usage": [], "gaps": []}
    for i, event in enumerate(data.get("events", [])[:MAX_ITEMS]):
        model["events"].append(["events[" + str(i) + "]", clean.text(event.get("created_at"), 100), clean.text(event.get("message"), 1400)])
    for i, task in enumerate(data.get("tasks", [])[:MAX_ITEMS]):
        model["tasks"].append(["tasks[" + str(i) + "]", clean.text(task.get("name"), 350), clean.text(task.get("status"), 100)])
    for i, feedback in enumerate(data.get("feedback", [])[:MAX_ITEMS]):
        if isinstance(feedback, dict):
            feedback = next((feedback[k] for k in ("message", "comment", "text", "content") if isinstance(feedback.get(k), str)), "No supported feedback text supplied")
        model["feedback"].append(["feedback[" + str(i) + "]", clean.text(feedback, 1400)])
    # An explicit allowlist prevents arbitrary metadata, identities or provider keys leaking.
    allowed_usage = {"input_tokens", "output_tokens", "total_tokens", "tokens", "requests", "calls", "cost", "cost_usd", "estimated_cost", "duration_seconds", "total_cost", "total_calls", "total_requests", "total_input_tokens", "total_output_tokens"}
    for key, value in data.get("usage", {}).items():
        if key in allowed_usage and isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) and value >= 0:
            model["usage"].append([key, str(value)])
    model["operations"], model["operation_total"] = api_operations(data.get("openapi", {}), clean)
    model["counts"] = {key: len(data.get(key, [])) for key in ("events", "tasks", "feedback")}
    for key in ("brief", "stage"):
        if not data.get(key):
            model["gaps"].append("Project " + key + " was not supplied.")
    for key in ("events", "tasks", "feedback"):
        count = model["counts"][key]
        if not count:
            model["gaps"].append("No " + key + " evidence was supplied.")
        if count > MAX_ITEMS:
            model["gaps"].append(str(count - MAX_ITEMS) + " " + key + " records omitted after the first " + str(MAX_ITEMS) + ".")
    if not model["usage"]:
        model["gaps"].append("No recognized nonnegative numeric usage metrics were supplied.")
    elif len(model["usage"]) < len(data.get("usage", {})):
        model["gaps"].append("Unsupported usage fields were omitted; only allowlisted numeric metrics are shown.")
    if not model["operations"]:
        model["gaps"].append("No OpenAPI operations were supplied; endpoint behavior cannot be documented.")
    if any(o["method"] == "REF" for o in model["operations"]):
        model["gaps"].append("One or more OpenAPI path references could not be resolved; declared operation counts exclude those paths.")
    if model["operation_total"] > MAX_OPERATIONS:
        model["gaps"].append(str(model["operation_total"] - MAX_OPERATIONS) + " API operations omitted by the display limit.")
    model["gaps"].extend([
        "No application screens, roles or verified step-by-step UI flows were supplied. The user guide contains suggested review steps only.",
        "Task status and event text are supplied claims, not independent proof of passing tests, production readiness or runtime security.",
        "No dedicated test results, vulnerability scan, accessibility audit or compliance assessment is defined by this input contract. Embedded claims are reproduced only as unverified evidence.",
        "Compliance certification, legal conformity, deployment health and successful API execution are not established by this export.",
    ])
    return model


def documents(m):
    """Small shared document model: heading, paragraph, table, and page break."""
    P = lambda text: ("p", text)
    H = lambda text: ("h", text)
    T = lambda heads, rows, widths=None: ("table", heads, rows, widths)
    baseline = "Source: supplied project JSON only. Evidence is not independently verified. Generated " + m["generated"] + "."
    docs = {}
    docs["project-brief.pdf"] = ("Project brief", [
        P(baseline), H("01 / Project intent"), P(m["brief"]),
        T(["Declared stage", "Evidence supplied"], [[m["stage"], str(m["counts"]["tasks"]) + " task records; " + str(m["counts"]["events"]) + " event records; " + str(m["counts"]["feedback"]) + " feedback records."]]),
        H("02 / Task scope and declared status"), P("Statuses below are preserved as reported. They do not imply acceptance or a passing test."),
        T(["Source", "Task", "Declared status"], m["tasks"] or [["—", "No task evidence supplied", "Unknown"]], [0.16, 0.62, 0.22]),
        H("03 / Activity evidence"), T(["Source", "Supplied timestamp", "Reported activity"], m["events"] or [["—", "—", "No activity evidence supplied"]], [0.16, 0.22, 0.62]),
        H("04 / Usage as supplied"), P("No pricing, currency or billing reconciliation is inferred. A cost metric has an unspecified currency unless its key explicitly says USD."),
        T(["Metric", "Reported value"], m["usage"] or [["—", "No recognized metrics supplied"]]),
        H("05 / Feedback"), T(["Source", "Reported feedback"], m["feedback"] or [["—", "No feedback supplied"]], [0.18, 0.82]),
        H("06 / Gaps and decisions needed"), *[P(x) for x in m["gaps"]],
    ])
    api = [P(baseline), P("Reference derived from supplied OpenAPI path operations. This is a compact reference, not a full OpenAPI validator or API client. Server addresses, examples, default values, extensions and credential material are intentionally omitted. No API calls were made."),
           P("Display limits per operation: 32 parameters, 8 request content types, 16 responses, 4 response content types each. Each schema summary shows up to 16 field and required names. Additional material must be reviewed in the original specification. External references are never fetched."),
           H("01 / Coverage"), P(str(m["operation_total"]) + " declared HTTP operations; " + str(sum(o["method"] != "REF" for o in m["operations"])) + " rendered. Schema summaries show top-level fields; nested structures, constraints, scopes, headers, callbacks and links require review in the original specification.")]
    if not m["operations"]:
        api.extend([H("API evidence gap"), P("Provide an OpenAPI 3.x object with paths, operations, parameters, requestBody and responses. No endpoints have been invented.")])
    for i, op in enumerate(m["operations"], 1):
        api.extend([H(str(i).zfill(2) + " / " + op["method"] + " " + op["path"]), P(op["summary"]), P(op["security"]),
                    T(["Parameter", "Location", "Requirement", "Schema"], op["parameters"] or [["—", "—", "—", "No parameters declared"]], [0.21, 0.12, 0.21, 0.46]),
                    T(["Request content type", "Body schema"], op["requests"] or [["—", "No request body declared"]], [0.3, 0.7]),
                    T(["Response", "Description / schema"], op["responses"] or [["—", "No responses supplied"]], [0.16, 0.84])])
    docs["api-reference.pdf"] = ("API reference", api)
    docs["user-guide.pdf"] = ("User guide", [
        P(baseline), H("01 / What this project is for"), P(m["brief"]),
        H("02 / Readiness before use"), P("Declared project stage: " + m["stage"] + ". The supplied data does not establish a working application, available roles, sign-in method or production URL. Obtain those details from the project owner before using a live service."),
        H("03 / Suggested project review workflow"), P("The following is guidance for reviewing this evidence package. These steps are not verified application UI instructions."),
        T(["Step", "Action", "Expected review result"], [
            ["1", "Read project-brief.pdf and compare the brief with your intended outcome.", "Record any missing scope or acceptance criteria."],
            ["2", "Review the supplied task and event records.", "Ask for evidence behind reported completion; resolve unknown statuses."],
            ["3", "For integrations, read api-reference.pdf with the original OpenAPI specification.", "Confirm authentication, server address, full schemas and runtime behavior with the owner."],
            ["4", "Review qa-security-compliance.pdf before release.", "Collect reproducible test output, security findings and required approvals."],
            ["5", "Review presentation.html and narration.vtt together.", "Use the slide numbers to discuss decisions and evidence gaps."],
        ], [0.08, 0.49, 0.43]),
        H("04 / Supplied work to review"), T(["Source", "Task", "Reported status"], m["tasks"] or [["—", "No tasks supplied", "Unknown"]], [0.16, 0.62, 0.22]),
        H("05 / Feedback and support"), P("No support address or escalation contact is inferred. Ask the project owner to supply the user roles, actual screen sequence, support channel and acceptance procedure."),
        T(["Source", "Feedback"], m["feedback"] or [["—", "No feedback supplied"]], [0.18, 0.82]),
        H("06 / Reading the presentation offline"), P("Open presentation.html in a browser. Use the next/previous slide links or scroll; print to paper or PDF using the browser's print function. The VTT file is a separate narration transcript with one timed cue per slide; it is not an audio recording and is not automatically played by the HTML."),
    ])
    docs["qa-security-compliance.pdf"] = ("QA, security & compliance evidence", [
        P(baseline), H("01 / Assessment boundary"), P("This report inventories supplied claims and missing evidence. The export generator does not run the application, call APIs, scan code, test access controls or certify compliance. No pass or fail verdict is assigned to the project."),
        H("02 / Evidence coverage"), T(["Area", "Evidence state", "Required next evidence"], [
            ["Functional QA", "Unverified supplied task/event claims only", "Dated test run, environment, cases, expected/actual results and failure details"],
            ["API behavior", "Specification only" if m["operations"] else "No operation specification supplied", "Executed request/response checks with secret values removed"],
            ["Authentication & authorization", "Not independently assessed", "Role matrix, negative access tests and session/token handling review"],
            ["Security", "Not independently assessed", "Dependency/code scan, threat review, validated findings and remediation evidence"],
            ["Privacy & data handling", "Not independently assessed", "Data inventory, retention/deletion rules, consent basis and access restrictions"],
            ["Accessibility & performance", "Not independently assessed", "Accessibility audit and reproducible performance measurements"],
            ["Compliance", "No determination", "Applicable obligations, control mapping and qualified reviewer approval"],
        ], [0.23, 0.31, 0.46]),
        H("03 / Supplied task evidence register"), P("Labels such as done, passed or secure remain unverified source statements. A completed task is not treated as a test result."),
        T(["Source", "Claim", "Reported status"], m["tasks"] or [["—", "No task evidence supplied", "Unknown"]], [0.16, 0.62, 0.22]),
        H("04 / Supplied activity evidence register"), T(["Source", "Supplied timestamp", "Unverified source text"], m["events"] or [["—", "—", "No event evidence supplied"]], [0.16, 0.22, 0.62]),
        H("05 / Gaps requiring review"), *[P(x) for x in m["gaps"]],
        H("06 / Export privacy and integrity"), P("Exports use an allowlist for structured metadata and omit API example/default values, servers and arbitrary extensions. Common credentials, emails, IP addresses and local paths are redacted from visible text. Redaction is heuristic: unlabeled secrets and other personal data may remain. Human review is required before sharing. The manifest lists file hashes to detect later changes; hashes do not certify the truth of input claims."),
    ])
    return docs


def render_pdf(path, title, elements, m):
    try:
        import reportlab
        from reportlab.lib import colors
        from reportlab.lib.enums import TA_LEFT
        from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
        from reportlab.lib.pagesizes import A4
        from reportlab.pdfbase import pdfmetrics
        from reportlab.pdfbase.ttfonts import TTFont
        from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
    except ImportError as exc:
        raise ExportError("Missing dependency: install delivery/requirements.txt into your Python environment") from exc
    fontdir = Path(reportlab.__file__).parent / "fonts"
    for face, filename in (("Studio", "Vera.ttf"), ("StudioBold", "VeraBd.ttf")):
        if face not in pdfmetrics.getRegisteredFontNames():
            pdfmetrics.registerFont(TTFont(face, str(fontdir / filename)))
    pdfmetrics.registerFontFamily("Studio", normal="Studio", bold="StudioBold", italic="Studio", boldItalic="StudioBold")
    chars = pdfmetrics.getFont("Studio").face.charWidths
    missing = set()
    def safe(text):
        value = str(text)
        missing.update(c for c in value if ord(c) not in chars and c not in "\n\t")
        value = "".join(c if ord(c) in chars or c in "\n\t" else "?" for c in value)
        # Every value is plain text, never ReportLab markup from input.
        return html.escape(value, quote=True).replace("\n", "<br/>")
    charcoal, orange = colors.HexColor("#181b20"), colors.HexColor("#ff792f")
    gold, mint = colors.HexColor("#e6bd66"), colors.HexColor("#8bdbbc")
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(name="StudioBody", fontName="Studio", fontSize=9, leading=14, textColor=charcoal, spaceAfter=9, splitLongWords=True))
    styles.add(ParagraphStyle(name="StudioH", fontName="StudioBold", fontSize=13, leading=18, textColor=charcoal, spaceBefore=16, spaceAfter=9, keepWithNext=True))
    styles.add(ParagraphStyle(name="StudioCell", fontName="Studio", fontSize=7.4, leading=11, textColor=charcoal, splitLongWords=True))
    styles.add(ParagraphStyle(name="StudioHeadCell", fontName="StudioBold", fontSize=7.4, leading=11, textColor=colors.white, splitLongWords=True))
    styles.add(ParagraphStyle(name="StudioTitle", fontName="StudioBold", fontSize=28, leading=34, textColor=charcoal, spaceAfter=12))
    styles.add(ParagraphStyle(name="StudioProject", fontName="StudioBold", fontSize=15, leading=21, textColor=colors.HexColor("#a33b00"), spaceAfter=14))
    def p(text, style="StudioBody"):
        return Paragraph(safe(text), styles[style])
    width, height = A4
    usable = width - 88
    story = [p("RISEUP LABS / STUDIO", "StudioH"), p(title, "StudioTitle"), p(m["name"], "StudioProject"), p("EVIDENCE FIRST  /  OFFLINE PROJECT EXPORT"), Spacer(1, 8)]
    for element in elements:
        if element[0] == "p":
            story.append(p(element[1]))
        elif element[0] == "h":
            story.append(p(element[1], "StudioH"))
        elif element[0] == "table":
            _, heads, rows, widths = element
            col_widths = [usable * x for x in widths] if widths else [usable / len(heads)] * len(heads)
            cells = [[p(x, "StudioHeadCell") for x in heads]]
            cells.extend([[p(x, "StudioCell") for x in row] for row in rows])
            table = Table(cells, colWidths=col_widths, repeatRows=1, hAlign="LEFT", splitByRow=1, splitInRow=1)
            table.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), charcoal), ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.HexColor("#f3f5f3"), colors.white]),
                ("LINEBELOW", (0, 0), (-1, 0), 2, orange), ("LINEBELOW", (0, 1), (-1, -1), 0.35, colors.HexColor("#d9dfdd")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"), ("TOPPADDING", (0, 0), (-1, -1), 8), ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                ("LEFTPADDING", (0, 0), (-1, -1), 8), ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ]))
            story.extend([table, Spacer(1, 10)])
    def page(canvas, doc):
        canvas.saveState()
        canvas.setFillColor(charcoal)
        canvas.rect(0, height - 14, width, 14, fill=1, stroke=0)
        canvas.setFillColor(orange)
        canvas.rect(44, height - 19, 100, 5, fill=1, stroke=0)
        canvas.setStrokeColor(gold)
        canvas.line(44, 40, width - 44, 40)
        canvas.setFillColor(charcoal)
        canvas.setFont("Studio", 7)
        canvas.drawString(44, 28, "RISEUP LABS STUDIO  |  Supplied evidence; independently unverified")
        canvas.drawRightString(width - 44, 28, str(doc.page))
        canvas.setFillColor(mint)
        canvas.rect(width - 56, height - 30, 12, 4, fill=1, stroke=0)
        canvas.restoreState()
    doc = SimpleDocTemplate(str(path), pagesize=A4, rightMargin=44, leftMargin=44, topMargin=42, bottomMargin=54,
                            title=title, author="Riseup Labs Studio", subject="Supplied project evidence — not independently verified")
    doc.build(story, onFirstPage=page, onLaterPages=page)
    return len(missing)


def slides(m):
    task_lines = [row[1] + " — " + row[2] for row in m["tasks"][:6]] or ["No task records supplied."]
    api_lines = [o["method"] + " " + o["path"] + " — " + o["summary"][:180] for o in m["operations"][:5]] or ["No API operations supplied."]
    return [
        ("Project / evidence briefing", m["name"], [m["brief"][:1400], "Declared stage: " + m["stage"]], "This is the project evidence briefing for " + m["name"] + ". The declared stage is " + m["stage"] + ". All claims come from supplied project data and have not been independently verified."),
        ("Intent", "What the supplied brief says", [m["brief"][:2200]], "The supplied project brief says: " + m["brief"][:2200]),
        ("Scope", "Tasks and declared status", task_lines, "The input contains " + str(m["counts"]["tasks"]) + " task records. Here are the first reported items. " + ". ".join(task_lines) + ". These statuses do not prove test completion."),
        ("Activity", "Reported project evidence", [r[1] + " — " + r[2][:260] for r in m["events"][:5]] or ["No event evidence supplied."], "The input contains " + str(m["counts"]["events"]) + " event records. Event messages are source claims. The full exported registers identify each supplied record by its input location."),
        ("Usage", "Reported resource metrics", [r[0] + ": " + r[1] for r in m["usage"][:8]] or ["No recognized numeric metrics supplied."], "Usage metrics are shown exactly as supplied. No billing reconciliation or price estimate has been calculated. A cost value has no assumed currency unless its field explicitly names U S dollars."),
        ("Integration", "API contract snapshot", [str(m["operation_total"]) + " declared HTTP operations."] + api_lines + ["No API execution or authentication enforcement was verified."], "The supplied specification declares " + str(m["operation_total"]) + " HTTP operations. This snapshot summarizes the contract. No endpoints were called. Consult the API reference and original specification before integration."),
        ("User guide", "A suggested review sequence", ["Read the brief and confirm scope.", "Review reported tasks and ask for completion evidence.", "Confirm roles, screens, support and integration details with the owner.", "Collect QA and security evidence before release."], "This is a suggested evidence review workflow, not a verified application tutorial. Read the project brief, review reported tasks, confirm real user flows with the owner, and collect test and security evidence before release."),
        ("Quality / trust", "No readiness verdict inferred", ["Functional QA: not independently assessed.", "Security and privacy: not independently assessed.", "Compliance: no certification or legal determination.", "Task status and text claims are not independent evidence."], "This package does not certify quality, security, privacy or compliance. Task status and event text alone do not establish release readiness. Request reproducible test results, a security review and applicable control approvals."),
        ("Voice of project", "Feedback as supplied", [r[1][:300] for r in m["feedback"][:5]] or ["No feedback supplied."], "The input contains " + str(m["counts"]["feedback"]) + " feedback records. Feedback is reported source text, not confirmed acceptance. Review the complete feedback register in the project brief."),
        ("Next decisions", "Close the evidence gaps", m["gaps"][:6], "Before sharing or releasing, review the evidence gaps, obtain missing application and testing details, and inspect the exports for remaining private values. Common sensitive values were redacted heuristically. Human review is still required."),
    ]


def render_html(path, m, deck):
    esc = html.escape
    sections = []
    for i, (label, title, bullets, narration) in enumerate(deck, 1):
        prev = max(1, i - 1)
        nxt = min(len(deck), i + 1)
        sections.append('<section class="slide" id="slide-' + str(i) + '" aria-labelledby="title-' + str(i) + '"><header><span>RISEUP LABS / STUDIO</span><span>' + str(i).zfill(2) + ' / ' + str(len(deck)) + '</span></header><div class="eyebrow">' + esc(label) + '</div><h1 id="title-' + str(i) + '">' + esc(title) + '</h1><ul>' + ''.join('<li>' + esc(str(b)) + '</li>' for b in bullets) + '</ul><footer><span>Supplied evidence · independently unverified</span><nav aria-label="Slide navigation"><a href="#slide-' + str(prev) + '">Previous</a><a href="#slide-' + str(nxt) + '">Next</a></nav></footer></section>')
    output = '''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; script-src 'none'; base-uri 'none'; form-action 'none'">
<title>''' + esc(m["name"]) + ''' — project evidence briefing</title><style>
:root{color-scheme:dark;--charcoal:#181b20;--ember:#ff792f;--gold:#e6bd66;--mint:#8bdbbc;--ink:#f4f1e9}*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-snap-type:y proximity}body{margin:0;background:var(--charcoal);color:var(--ink);font-family:Arial,Helvetica,sans-serif;line-height:1.5}.skip{position:absolute;left:12px;top:-100px}.skip:focus{top:10px}a{color:var(--mint);text-underline-offset:4px}a:focus-visible{outline:3px solid var(--gold);outline-offset:5px}.slide{max-width:1440px;min-height:100vh;margin:auto;padding:clamp(24px,5vw,80px);border-top:8px solid var(--ember);scroll-snap-align:start;display:flex;flex-direction:column;overflow-wrap:anywhere}header,footer{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap;font-size:.78rem;letter-spacing:.06em}header{color:var(--mint);margin-bottom:clamp(32px,7vh,80px)}.eyebrow{color:var(--gold);text-transform:uppercase;font-size:.8rem;letter-spacing:.16em}h1{font-size:clamp(2rem,4.3vw,4.8rem);line-height:1.07;max-width:24ch;margin:.4em 0 .6em;font-weight:750}ul{padding-left:1.2em;max-width:100%;font-size:clamp(1rem,1.5vw,1.5rem);margin:0 0 30px}li{padding-left:.3em;margin:0 0 .65em;white-space:pre-wrap}li::marker{color:var(--ember)}footer{margin-top:auto;padding-top:25px;border-top:1px solid #555b61;color:#c6cbc8}nav{display:flex;gap:24px}.meta{padding:20px clamp(24px,5vw,80px);font-size:.85rem;color:#c6cbc8}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}@media(max-width:600px){.slide{min-height:100svh}header{font-size:.65rem;margin-bottom:36px}h1{font-size:2.2rem}footer{font-size:.7rem}}@media print{:root{color-scheme:light}body{background:white;color:#181b20}.slide{min-height:0;height:auto;break-after:page;border-top:5px solid #ff792f;padding:1cm;max-width:none}header{margin-bottom:1cm}h1{font-size:30pt}ul{font-size:13pt}.eyebrow,header,footer{color:#41454a}footer{margin-top:1cm}nav,.skip,.meta{display:none}a{color:#181b20}@page{size:A4 landscape;margin:1cm}}
</style></head><body><a class="skip" href="#slide-1">Skip to slides</a><div class="meta">Offline slide deck · ''' + esc(m["generated"]) + ''' · Narration transcript: narration.vtt (separate file; no audio). Scroll or use slide links.</div><main>''' + "\n".join(sections) + "</main></body></html>\n"
    path.write_text(output, encoding="utf-8")


def vtt_time(seconds):
    return "%02d:%02d:%02d.000" % (seconds // 3600, seconds % 3600 // 60, seconds % 60)


def render_vtt(path, deck):
    output, elapsed = ["WEBVTT", "", "NOTE Suggested narration timing at 140 words per minute; no audio is generated.", ""], 0
    timings = []
    for i, (_, title, _, narration) in enumerate(deck, 1):
        duration = max(12, math.ceil(len(narration.split()) / 140 * 60))
        # Escape cue markup, arrows and line breaks from untrusted input.
        text = html.escape(narration, quote=False).replace("-->", "—").replace("\r", " ").replace("\n", " ")
        output.extend(["slide-" + str(i), vtt_time(elapsed) + " --> " + vtt_time(elapsed + duration), text, ""])
        timings.append({"slide": i, "start_seconds": elapsed, "end_seconds": elapsed + duration})
        elapsed += duration
    path.write_text("\n".join(output) + "\n", encoding="utf-8")
    return timings


def export(input_path, output_dir):
    if not input_path.is_file():
        raise ExportError("Input file does not exist or is not a regular file")
    with input_path.open("rb") as source:
        raw = source.read(MAX_INPUT + 1)
    if len(raw) > MAX_INPUT:
        raise ExportError("Input exceeds the 4 MiB limit")
    data = strict_json(raw)
    clean = Cleaner()
    model = build_model(data, clean)
    output_dir.mkdir(parents=True, exist_ok=True)
    for filename in FILES:
        target = output_dir / filename
        if target.is_symlink() or target.is_dir() or target.resolve() == input_path.resolve():
            raise ExportError("Output conflicts with input, directory or symbolic link")
    # Build every artifact before replacing the prior export. Never use user-provided filenames.
    with tempfile.TemporaryDirectory(prefix=".studio-export-", dir=output_dir) as temp:
        work = Path(temp)
        missing_glyphs = 0
        for filename, (title, elements) in documents(model).items():
            missing_glyphs = max(missing_glyphs, render_pdf(work / filename, title, elements, model))
        deck = slides(model)
        render_html(work / "presentation.html", model, deck)
        timings = render_vtt(work / "narration.vtt", deck)
        artifacts = []
        for filename in FILES[:-1]:
            content = (work / filename).read_bytes()
            artifacts.append({"file": filename, "bytes": len(content), "sha256": hashlib.sha256(content).hexdigest()})
        manifest = {"export_version": 1, "generated_at": model["generated"], "source_sha256": hashlib.sha256(raw).hexdigest(),
                    "project_name": model["name"], "evidence_status": "supplied claims; not independently verified",
                    "artifacts": artifacts, "source_counts": model["counts"], "api_operations_declared": model["operation_total"],
                    "api_operation_display_limit": MAX_OPERATIONS, "record_display_limit": MAX_ITEMS,
                    "redaction_matches": clean.redactions, "text_fields_truncated": clean.truncations,
                    "pdf_unsupported_character_count_max_per_document": missing_glyphs,
                    "gaps": model["gaps"], "narration_cues": timings,
                    "limitations": ["Privacy redaction is heuristic; review before sharing.", "PDF uses bundled Bitstream Vera fonts; unsupported characters become ?. HTML and VTT retain Unicode.", "API reference is an OpenAPI 3.x summary, not full schema expansion or runtime validation.", "Narration is text only; timings are suggested, not synchronized to recorded audio.", "No network access, remote assets, JavaScript or executable user content."]}
        (work / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False, allow_nan=False) + "\n", encoding="utf-8")
        for filename in FILES:
            os.replace(work / filename, output_dir / filename)
    return manifest


def main(argv=None):
    parser = argparse.ArgumentParser(description="Create offline Riseup Labs Studio PDF, HTML and VTT project exports.")
    parser.add_argument("input_json", type=Path)
    parser.add_argument("outdir", type=Path)
    args = parser.parse_args(argv)
    try:
        manifest = export(args.input_json, args.outdir)
    except Exception as exc:
        # Do not echo raw input, filesystem paths, secrets or arbitrary exception details.
        message = str(exc) if isinstance(exc, ExportError) else "Export failed; check input shape, output permissions and dependency compatibility"
        print("Export error: " + message, file=sys.stderr)
        return 2
    print("Created 7 offline artifacts; " + str(manifest["redaction_matches"]) + " redaction matches. Review gaps and privacy before sharing.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
