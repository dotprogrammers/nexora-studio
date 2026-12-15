"""Example local HTTP service, Python 3.9+."""
import json
import os
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SERVICE = "@@ID@@"
ITEMS = [{"id": 1, "title": "Review brief", "state": "open"},
         {"id": 2, "title": "Plan work", "state": "done"}]


class Handler(BaseHTTPRequestHandler):
    def reply(self, code, value):
        data = json.dumps(value).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def error(self, code, reason):
        self.reply(code, {"error": reason})

    def do_GET(self):
        path = self.path.split("?")[0]
        if path in ("/health", "/ready"):
            return self.reply(200, {"service": SERVICE, "status": "ok" if path == "/health" else "ready"})
        if path == "/work-items":
            return self.reply(200, {"items": ITEMS})
        if path == "/estimates":
            return self.error(405, "method_not_allowed")
        if path.startswith("/work-items/"):
            key = path[12:]
            if not re.fullmatch(r"[1-9][0-9]{0,8}", key):
                return self.error(400, "invalid_id")
            for item in ITEMS:
                if item["id"] == int(key):
                    return self.reply(200, item)
        return self.error(404, "not_found")

    def do_POST(self):
        if self.path.split("?")[0] != "/estimates":
            return self.error(405, "method_not_allowed")
        if self.headers.get("Content-Type", "").split(";")[0].strip().lower() != "text/plain":
            return self.error(415, "unsupported_media_type")
        size = self.headers.get("Content-Length", "")
        if size not in ("1", "2", "3", "4"):
            return self.error(400, "invalid_minutes")
        body = self.rfile.read(int(size))
        if not re.fullmatch(rb"[1-9][0-9]{0,3}", body) or int(body) > 1440:
            return self.error(400, "invalid_minutes")
        minutes = int(body)
        self.reply(200, {"minutes": minutes, "blocks": (minutes + 14) // 15})

    def unsupported(self):
        self.error(405, "method_not_allowed")

    do_DELETE = do_PATCH = do_PUT = do_OPTIONS = unsupported


if __name__ == "__main__":
    host = "0.0.0.0" if os.getenv("HOST") == "0.0.0.0" else "127.0.0.1"
    ThreadingHTTPServer((host, int(os.getenv("PORT", "@@PORT@@"))), Handler).serve_forever()
