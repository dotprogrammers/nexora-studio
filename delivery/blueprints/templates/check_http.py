"""Black-box contract checks. Requires a running service on loopback."""
import argparse
import http.client
import json

SERVICE = "@@ID@@"
PORT = int("@@PORT@@")
ITEMS = [{"id": 1, "title": "Review brief", "state": "open"},
         {"id": 2, "title": "Plan work", "state": "done"}]


def request(port, method, path, body=None, media="text/plain"):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=3)
    try:
        conn.request(method, path, body=body, headers={"Content-Type": media})
        response = conn.getresponse()
        if response.getheader("Content-Type", "").split(";")[0] != "application/json":
            raise RuntimeError("expected JSON response for " + path)
        return response.status, json.loads(response.read(65536))
    finally:
        conn.close()


def check(port):
    cases = [
        ("GET", "/health", None, 200, {"status": "ok", "service": SERVICE}),
        ("GET", "/ready", None, 200, {"status": "ready", "service": SERVICE}),
        ("GET", "/work-items", None, 200, {"items": ITEMS}),
        ("GET", "/work-items/1", None, 200, ITEMS[0]),
        ("GET", "/work-items/2?view=detail", None, 200, ITEMS[1]),
        ("GET", "/work-items/3", None, 404, {"error": "not_found"}),
        ("GET", "/work-items/abc", None, 400, {"error": "invalid_id"}),
        ("GET", "/missing", None, 404, {"error": "not_found"}),
        ("POST", "/work-items", "", 405, {"error": "method_not_allowed"}),
        ("GET", "/estimates", None, 405, {"error": "method_not_allowed"}),
        ("POST", "/estimates", "16", 200, {"minutes": 16, "blocks": 2}),
        ("POST", "/estimates", "1440", 200, {"minutes": 1440, "blocks": 96}),
        ("POST", "/estimates", "1441", 400, {"error": "invalid_minutes"}),
        ("POST", "/estimates", "0", 400, {"error": "invalid_minutes"}),
        ("POST", "/estimates", "abc", 400, {"error": "invalid_minutes"}),
        ("POST", "/estimates", "12345", 400, {"error": "invalid_minutes"}),
        ("POST", "/estimates", "15", 415, {"error": "unsupported_media_type"}, "application/json"),
    ]
    for method, path, body, code, payload, *media in cases:
        actual = request(port, method, path, body, *media)
        if actual != (code, payload):
            raise RuntimeError("%s %s %s failed, got %r" % (SERVICE, method, path, actual))
    print("%s: %d HTTP contract checks passed" % (SERVICE, len(cases)), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=PORT)
    check(parser.parse_args().port)
