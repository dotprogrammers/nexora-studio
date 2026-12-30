"""Exercise the actual Chrome suite against good/bad local HTTP fixtures; never production."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import tempfile
import threading
import unittest

from acceptance import CHAPTERS, Suite, validate_origin


class FixtureHandler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        self.server.posts += 1
        self.send_error(405)

    def do_GET(self):
        bad = self.server.bad
        if self.path == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
            return
        payload = None
        status = 200
        if self.path == "/api/health":
            payload = {"status": "ok"}
        elif self.path == "/api/projects":
            status = 200 if bad else 401
            payload = {"message": "Unauthenticated."}
        elif self.path == "/api/openapi.json":
            payload = {} if bad else {"openapi": "3.0.3", "info": {"title": "Fixture", "version": "1"},
                                      "paths": {"/api/projects": {"get": {"responses": {"401": {"description": "Unauthorized"}}}}}}
        if payload is not None:
            body = json.dumps(payload).encode()
            content_type = "application/json"
        else:
            heading = {"/": "Nexora Studio", "/login": "Sign in", "/admin": "Admin · Sign in",
                       "/project-runs": "Recorded projects and replays"}.get(self.path, "Not found")
            broken = """<div style="width:2000px">Overflow fixture</div><script>
                console.error('Fixture console error');
                fetch('/api/mutation', {method:'POST'}).catch(() => {});
                setTimeout(() => { throw new Error('Fixture runtime error'); }, 20);
                </script>""" if bad else ""
            landing = ""
            if self.path == "/":
                landing = ('<section id="benefits">Project brief</section>'
                           '<a href="/demo/login">Try demo</a> <a href="/login">Sign in</a>'
                           '<section id="examples"><button>Word</button><button>PDF</button><button>Text</button>'
                           '<a download href="/source">Source</a><a download href="/output">Results</a></section>'
                           '<section id="tour"><video style="width:240px" src="/studio-tour.mp4" preload="none">'
                           '<track kind="captions" src="/studio-tour.vtt"></video><select>'
                           + '<option>Chapter</option>' * CHAPTERS + '</select></section>')
                if bad:
                    landing += '<a href="/architecture">Architecture</a>'
            body = ("<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'>"
                    "<title>Studio fixture</title><style>body{margin:0;background:#17191b;color:#7C3AED;font:20px system-ui}"
                    "canvas{max-width:100%}</style></head><body><main><h1 id='landing-title'>" + heading + "</h1>"
                    "<p>Read-only acceptance fixture for Nexora Studio.</p>"
                    + landing
                    + broken + "</main></body></html>").encode()
            content_type = "text/html; charset=utf-8"
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


class AcceptanceTests(unittest.TestCase):
    def test_origin_safety(self):
        self.assertEqual(validate_origin("https://studio.cuteadmoa.site/"), "https://studio.cuteadmoa.site")
        self.assertEqual(validate_origin("http://127.0.0.1:1234", True), "http://127.0.0.1:1234")
        for origin, allow in (("http://studio.cuteadmoa.site", False), ("http://studio.cuteadmoa.site", True),
                              ("https://name:secret@example.com", False), ("https://example.com/path", False),
                              ("https://example.com?x=1", False), ("file:///etc/passwd", False)):
            with self.subTest(origin=origin):
                with self.assertRaises(ValueError):
                    validate_origin(origin, allow)

    def run_fixture(self, bad):
        server = ThreadingHTTPServer(("127.0.0.1", 0), FixtureHandler)
        server.bad = bad
        server.posts = 0
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with tempfile.TemporaryDirectory(prefix="studio-qa-fixture-") as directory:
                suite = Suite("http://127.0.0.1:%d" % server.server_port, directory, timeout=10000, settle=100)
                result = suite.run()
                self.assertTrue((Path(directory) / "report.html").is_file())
                self.assertEqual(json.loads((Path(directory) / "report.json").read_text())["passed"], result["passed"])
                self.assertEqual(len(list(Path(directory).glob("*.png"))), 12)
                return result, server.posts
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=5)

    def test_good_fixture_passes_in_installed_chrome(self):
        result, posts = self.run_fixture(False)
        self.assertTrue(result["passed"], [c for c in result["checks"] if not c["passed"]])
        self.assertEqual(posts, 0)

    def test_bad_fixture_fails_and_post_never_reaches_server(self):
        result, posts = self.run_fixture(True)
        self.assertFalse(result["passed"])
        failed_names = {c["name"] for c in result["checks"] if not c["passed"]}
        for name in ("/api/projects status", "OpenAPI document", "desktop / horizontal overflow",
                     "desktop / customer focus", "desktop / page errors", "desktop / console errors", "desktop / blocked mutations"):
            self.assertIn(name, failed_names)
        self.assertEqual(posts, 0, "Mutation guard must stop the request before it reaches the server")


if __name__ == "__main__":
    unittest.main()
