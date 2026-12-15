#!/usr/bin/env python3
"""Offline intake for synthetic Figma export descriptors.

HONEST BOUNDARY
---------------
This module consumes a *descriptor* -- a bounded JSON summary of a Figma
file's node tree -- never the Figma REST API. It makes no network calls,
reads no token and downloads no asset. A real Figma read requires a
personal access token or OAuth grant entered in Admin (encrypted there)
plus a production worker with network access; that worker would fetch the
file, reduce it to this descriptor shape, and hand the descriptor to this
intake. Nothing here fakes a live Figma call, and a summary produced here
describes only what the descriptor contains.

DESCRIPTOR SCHEMA (``figma-descriptor@1``)
------------------------------------------
Top level:
  {
    "schema": "figma-descriptor@1",        # required, exact
    "file": {"name": str, "key": str},      # key: server file id, opaque-ish
    "nodes": [NODE, ...]                    # required, non-empty array
  }

NODE:
  {
    "id": str,            # required, safe id (see below; slash allowed for style/component paths)
    "type": str,          # required, one of NODE_TYPES
    "name": str,          # required, <=120 chars, plain text
    "visible": bool,      # optional, default true
    "characters": str,    # optional (TEXT), <=2000 chars, plain text
    "style_id": str,      # optional (TEXT), safe id
    "component_key": str, # optional (COMPONENT / INSTANCE), safe id
    "children": [NODE]    # optional, array
  }

Limits (bounded intake): at most 1000 nodes total, depth at most 12,
names <=120 chars, text <=2000 chars, children per node <=200. Safe ids
match ^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$ and must be unique across the
descriptor. Any string value (name/text/file key/ids) that looks
credential-bearing (token shapes, key=value secrets, URLs, emails,
emails-like @, private keys) is rejected. Unknown node fields are
rejected so a future schema bump cannot silently smuggle data through.

CLI: ``python3 delivery/connectors/figma.py DESCRIPTOR.json``
prints the deterministic summary JSON and exits 0. Invalid descriptors
print ``{"decision": "deny", "reasons": [...]}`` and exit 1.
"""
import json
import re
import sys
from pathlib import Path

SCHEMA = "figma-descriptor@1"
MAX_BYTES = 1024 * 1024
MAX_NODES = 1000
MAX_DEPTH = 12
MAX_CHILDREN = 200
MAX_NAME = 120
MAX_TEXT = 2000
NODE_TYPES = ("DOCUMENT", "PAGE", "FRAME", "GROUP", "COMPONENT", "INSTANCE",
              "TEXT", "VECTOR", "RECTANGLE", "ELLIPSE", "LINE", "IMAGE")
NODE_FIELDS = {"id", "type", "name", "visible", "characters", "style_id",
               "component_key", "children"}
SAFE_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:/-]{0,63}$")
CREDENTIAL_VALUE = re.compile(
    r"(?i)(bearer\s|api[_ -]?key|password|passwd|secret|token)\s*[:=]"
    r"|sk-[A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9_]{8,}|github_pat_"
    r"|AKIA[A-Z0-9]{16}|BEGIN [A-Z ]*PRIVATE KEY"
    r"|\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b"
    r"|[^\s]@[^\s]+\.[^\s]+|https?://|www\.")


class DescriptorError(Exception):
    pass


def _clean(value, what, limit):
    if not isinstance(value, str) or not value.strip():
        raise DescriptorError("%s must be a non-empty string" % what)
    if len(value) > limit:
        raise DescriptorError("%s exceeds %d characters" % (what, limit))
    if CREDENTIAL_VALUE.search(value) or any(ord(c) < 32 and c not in (9,) for c in value):
        raise DescriptorError("%s looks credential-bearing or contains control characters" % what)
    return value.strip()


def _safe_id(value, what):
    if not isinstance(value, str) or not SAFE_ID.match(value) or CREDENTIAL_VALUE.search(value):
        raise DescriptorError("%s is not a safe identifier" % what)
    return value


def validate(descriptor):
    """Validate a parsed descriptor. Returns (summary, checklist)."""
    if not isinstance(descriptor, dict):
        raise DescriptorError("descriptor must be a JSON object")
    if descriptor.get("schema") != SCHEMA:
        raise DescriptorError("descriptor schema must be %s" % SCHEMA)
    extra = set(descriptor) - {"schema", "file", "nodes"}
    if extra:
        raise DescriptorError("unknown top-level fields: %s" % ", ".join(sorted(extra)))
    file_info = descriptor.get("file")
    if not isinstance(file_info, dict) or set(file_info) != {"name", "key"}:
        raise DescriptorError("file must contain exactly name and key")
    file_name = _clean(file_info["name"], "file.name", MAX_NAME)
    file_key = _safe_id(file_info["key"], "file.key")
    nodes = descriptor.get("nodes")
    if not isinstance(nodes, list) or not nodes:
        raise DescriptorError("nodes must be a non-empty array")

    stats = {"total": 0, "by_type": {}, "pages": 0, "frames": 0,
             "components": 0, "instances": 0, "text_nodes": 0,
             "hidden": 0, "images": 0}
    text_styles = {}
    component_keys = {}
    requirements = []
    seen_ids = set()

    def visit(node, depth, page_name):
        if depth > MAX_DEPTH:
            raise DescriptorError("node tree exceeds depth %d" % MAX_DEPTH)
        if not isinstance(node, dict):
            raise DescriptorError("node must be an object")
        unknown = set(node) - NODE_FIELDS
        if unknown:
            raise DescriptorError("unknown node fields: %s" % ", ".join(sorted(unknown)))
        stats["total"] += 1
        if stats["total"] > MAX_NODES:
            raise DescriptorError("descriptor exceeds %d nodes" % MAX_NODES)
        node_id = _safe_id(node.get("id"), "node id")
        if node_id in seen_ids:
            raise DescriptorError("duplicate node id: %s" % node_id)
        seen_ids.add(node_id)
        ntype = node.get("type")
        if ntype not in NODE_TYPES:
            raise DescriptorError("unsupported node type: %r" % (ntype,))
        name = _clean(node.get("name"), "node name", MAX_NAME)
        visible = node.get("visible", True)
        if not isinstance(visible, bool):
            raise DescriptorError("node visible must be a boolean")
        stats["by_type"][ntype] = stats["by_type"].get(ntype, 0) + 1
        if not visible:
            stats["hidden"] += 1
        current_page = page_name
        if ntype == "PAGE":
            stats["pages"] += 1
            current_page = name
        elif ntype == "FRAME":
            stats["frames"] += 1
            if visible and name:
                requirements.append({"kind": "frame", "node_id": node_id, "name": name,
                                     "page": current_page or "Unfiled",
                                     "action": "Rebuild frame at production fidelity; capture empty, loading and error states."})
        elif ntype == "COMPONENT":
            stats["components"] += 1
            key = node.get("component_key")
            if key is not None:
                key = _safe_id(key, "component_key")
                component_keys[key] = component_keys.get(key, 0) + 1
            if visible:
                requirements.append({"kind": "component", "node_id": node_id, "name": name,
                                     "page": current_page or "Unfiled",
                                     "action": "Implement as a reusable component with keyboard and narrow-screen states."})
        elif ntype == "INSTANCE":
            stats["instances"] += 1
            key = node.get("component_key")
            if key is None:
                raise DescriptorError("instance node requires component_key")
            key = _safe_id(key, "component_key")
            component_keys[key] = component_keys.get(key, 0) + 1
            requirements.append({"kind": "instance", "node_id": node_id, "name": name,
                                 "page": current_page or "Unfiled",
                                 "action": "Map to component %s; do not fork its markup." % key})
        elif ntype == "TEXT":
            stats["text_nodes"] += 1
            text = node.get("characters")
            if text is not None:
                _clean(text, "node characters", MAX_TEXT)
            style = node.get("style_id")
            if style is not None:
                style = _safe_id(style, "style_id")
                text_styles[style] = text_styles.get(style, 0) + 1
            if visible and (text or "").strip():
                requirements.append({"kind": "text", "node_id": node_id, "name": name,
                                     "page": current_page or "Unfiled",
                                     "action": "Use production copy; keep it plain text with no links or credentials."})
        elif ntype == "IMAGE":
            stats["images"] += 1
        children = node.get("children", [])
        if children is None:
            children = []
        if not isinstance(children, list):
            raise DescriptorError("node children must be an array")
        if len(children) > MAX_CHILDREN:
            raise DescriptorError("node exceeds %d children" % MAX_CHILDREN)
        for child in children:
            visit(child, depth + 1, current_page)

    for root in nodes:
        visit(root, 1, None)

    summary = {
        "schema": "riseuplabs-studio/figma-summary@1",
        "file": {"name": file_name, "key": file_key},
        "pages": stats["pages"],
        "frames": stats["frames"],
        "components": stats["components"],
        "instances": stats["instances"],
        "text_styles": {k: text_styles[k] for k in sorted(text_styles)},
        "component_keys": {k: component_keys[k] for k in sorted(component_keys)},
        "node_types": {k: stats["by_type"][k] for k in sorted(stats["by_type"])},
        "total_nodes": stats["total"],
        "hidden_nodes": stats["hidden"],
        "text_nodes": stats["text_nodes"],
        "image_nodes": stats["images"],
        "visual_requirements": requirements,
    }
    return summary


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    if len(argv) != 1:
        sys.stderr.write("usage: figma.py DESCRIPTOR.json\n")
        return 2
    try:
        raw = Path(argv[0]).read_bytes()
    except OSError:
        print(json.dumps({"decision": "deny", "reasons": ["descriptor_unreadable"]}, indent=2))
        return 1
    if len(raw) > MAX_BYTES:
        print(json.dumps({"decision": "deny", "reasons": ["descriptor_too_large"]}, indent=2))
        return 1
    try:
        descriptor = json.loads(raw.decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        print(json.dumps({"decision": "deny", "reasons": ["descriptor_not_json"]}, indent=2))
        return 1
    try:
        summary = validate(descriptor)
    except DescriptorError as exc:
        print(json.dumps({"decision": "deny", "reasons": [str(exc)]}, indent=2))
        return 1
    print(json.dumps(summary, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
