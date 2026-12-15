"""Meaningful export/privacy regressions; python3 -m unittest discover -s delivery -v."""
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import render


class Tags(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags, self.links = [], []

    def handle_starttag(self, tag, attrs):
        self.tags.append(tag)
        self.links.extend(value for key, value in attrs if key in ("href", "src"))


class ExportTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.input = self.root / "input.json"
        self.out = self.root / "out"

    def tearDown(self):
        self.tmp.cleanup()

    def run_export(self, data):
        self.input.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        return render.export(self.input, self.out)

    def test_complete_export_and_integrity(self):
        sample = json.loads((Path(__file__).parent / "example.json").read_text())
        manifest = self.run_export(sample)
        self.assertEqual(set(p.name for p in self.out.iterdir()), set(render.FILES))
        self.assertEqual(manifest["api_operations_declared"], 2)
        self.assertEqual(manifest["source_counts"]["events"], 2)
        for item in manifest["artifacts"]:
            content = (self.out / item["file"]).read_bytes()
            self.assertEqual(hashlib.sha256(content).hexdigest(), item["sha256"])
            if item["file"].endswith(".pdf"):
                self.assertTrue(content.startswith(b"%PDF-"))
                self.assertGreater(len(content), 10000)
        self.assertEqual(len(manifest["narration_cues"]), 10)
        for prev, nxt in zip(manifest["narration_cues"], manifest["narration_cues"][1:]):
            self.assertEqual(prev["end_seconds"], nxt["start_seconds"])
        self.assertEqual((self.out / "narration.vtt").read_text().count(" --> "), 10)

    def test_empty_input_does_not_invent_success(self):
        manifest = self.run_export({})
        self.assertEqual(manifest["api_operations_declared"], 0)
        html = (self.out / "presentation.html").read_text()
        self.assertIn("No API operations supplied", html)
        self.assertIn("No readiness verdict inferred", html)
        self.assertIn("not independently assessed", html)
        self.assertTrue(any("No events" in g for g in manifest["gaps"]))

    def test_secrets_and_script_are_inert_or_omitted(self):
        raw = '<script>alert("UNTRUSTED")</script><img src="https://hidden.example/x"> -->\n\nPRIVATE password=hunter22 contact person@example.com Bearer abcdef123456 token="secret value"'
        secret = "SHOULD_NEVER_RENDER_EXAMPLE"
        data = {"name": raw, "brief": raw, "events": [{"message": raw, "created_at": "2026-12-15T09:00:00Z"}],
                "usage": {"api_key": secret}, "feedback": [{"message": raw, "private_key": secret}],
                "openapi": {"servers": [{"url": secret}], "paths": {"/sample": {"get": {"summary": raw,
                "responses": {"200": {"description": "ok", "content": {"application/json": {"schema": {"type": "string", "example": secret, "default": secret}}}}}}}}}}
        manifest = self.run_export(data)
        self.assertGreater(manifest["redaction_matches"], 0)
        for filename in ("presentation.html", "narration.vtt", "manifest.json"):
            text = (self.out / filename).read_text()
            for private in (secret, "hunter22", "person@example.com", "abcdef123456", "secret value", "hidden.example"):
                self.assertNotIn(private, text)
        html = (self.out / "presentation.html").read_text()
        parser = Tags()
        parser.feed(html)
        self.assertNotIn("script", parser.tags)
        self.assertNotIn("img", parser.tags)
        self.assertTrue(all(link.startswith("#slide-") for link in parser.links))
        self.assertIn("&lt;script&gt;", html)
        self.assertEqual((self.out / "narration.vtt").read_text().count(" --> "), 10)

    def test_reference_handling_and_parameter_override(self):
        spec = {"paths": {"/items": {"parameters": [{"name": "q", "in": "query", "schema": {"type": "integer"}}],
                "get": {"parameters": [{"name": "q", "in": "query", "schema": {"type": "string"}}],
                        "responses": {"200": {"$ref": "#/components/responses/Ok"}, "500": {"$ref": "https://never.example/schema"}},
                        "security": [{}]}}}, "components": {"responses": {"Ok": {"description": "Resolved"}}}}
        ops, count = render.api_operations(spec, render.Cleaner())
        self.assertEqual(count, 1)
        self.assertEqual(len(ops[0]["parameters"]), 1)
        self.assertEqual(ops[0]["parameters"][0][-1], "string")
        self.assertEqual(ops[0]["responses"][0][1], "Resolved")
        self.assertIn("not fetched", ops[0]["responses"][1][1])
        self.assertIn("anonymous", ops[0]["security"])
        self.assertIn("cyclic", render.resolve_local({"$ref": "#/a"}, {"a": {"$ref": "#/a"}})[1])

    def test_private_labels_redacted_and_dates_preserved(self):
        cleaner = render.Cleaner()
        text = cleaner.text('2026-12-15T09:00:00Z 2026-12-15 access_token="hidden value" refreshToken=otherHidden +880 1712 345678')
        self.assertIn("2026-12-15T09:00:00Z", text)
        self.assertIn("2026-12-15", text)
        self.assertNotIn("hidden value", text)
        self.assertNotIn("otherHidden", text)
        self.assertNotIn("1712", text)

    def test_bounded_long_records_and_unicode_render(self):
        manifest = self.run_export({"name": "বাংলা project", "brief": "Long " * 1500,
                                    "tasks": [{"name": "verylongword" * 90, "status": "done"}] * 121})
        self.assertGreater(manifest["text_fields_truncated"], 0)
        self.assertGreater(manifest["pdf_unsupported_character_count_max_per_document"], 0)
        self.assertTrue(any("1 tasks records omitted" in gap for gap in manifest["gaps"]))
        self.assertIn("বাংলা", (self.out / "presentation.html").read_text())

    def test_bad_input_returns_safe_cli_error(self):
        for raw in ('[]', '{"events": {}}', '{"usage":{"cost":NaN}}', '{"usage":{"cost":1e999}}', '{"usage":{"tokens":' + '9' * 257 + '}}', '{"name":"a","name":"b"}', '{'):
            self.input.write_text(raw)
            result = subprocess.run([sys.executable, str(Path(render.__file__)), str(self.input), str(self.out)], capture_output=True, text=True)
            self.assertEqual(result.returncode, 2)
            self.assertIn("Export error:", result.stderr)
            self.assertNotIn("Traceback", result.stderr)

    def test_oversize_source_and_input_output_collision(self):
        self.input.write_bytes(b" " * (render.MAX_INPUT + 1))
        with self.assertRaisesRegex(render.ExportError, "4 MiB"):
            render.export(self.input, self.out)
        self.out.mkdir()
        collision = self.out / "manifest.json"
        collision.write_text("{}")
        with self.assertRaisesRegex(render.ExportError, "conflicts"):
            render.export(collision, self.out)
        self.assertEqual(collision.read_text(), "{}")

    def test_failure_preserves_existing_files_and_rejects_symlinks(self):
        self.run_export({"name": "before"})
        old = (self.out / "project-brief.pdf").read_bytes()
        with patch.object(render, "render_pdf", side_effect=render.ExportError("intentional test failure")):
            with self.assertRaises(render.ExportError):
                render.export(self.input, self.out)
        self.assertEqual((self.out / "project-brief.pdf").read_bytes(), old)
        (self.out / "project-brief.pdf").unlink()
        (self.out / "project-brief.pdf").symlink_to(self.input)
        with self.assertRaises(render.ExportError):
            render.export(self.input, self.out)


if __name__ == "__main__":
    unittest.main()
