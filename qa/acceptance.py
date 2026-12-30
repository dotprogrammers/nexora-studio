#!/usr/bin/env python3
"""Anonymous, GET-only production acceptance checks using installed Google Chrome."""

import argparse
from datetime import datetime, timezone
import html
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


PAGES = ("/", "/login", "/admin", "/project-runs")
VIEWPORTS = (("desktop", 1440, 900), ("mobile", 390, 844), ("narrow", 320, 740))
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
# The published film and the chapter menu come from the same list.
CHAPTERS = len(json.loads((Path(__file__).resolve().parents[1]/"web/src/tour-chapters.json").read_text()))


def validate_origin(value, allow_http=False):
    parsed = urlsplit(value)
    local = parsed.hostname in {"localhost", "127.0.0.1", "::1"}
    if (parsed.scheme != "https" and not (allow_http and local and parsed.scheme == "http")):
        raise ValueError("Use HTTPS; --allow-http permits HTTP only on localhost/loopback.")
    if not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise ValueError("Origin must have a host and no credentials, query, or fragment.")
    if parsed.path not in {"", "/"}:
        raise ValueError("Supply an origin without a path.")
    return value.rstrip("/")


class Suite:
    def __init__(self, origin, output, timeout=20000, settle=750):
        self.origin = origin
        self.output = Path(output)
        self.output.mkdir(parents=True, exist_ok=True)
        self.timeout = timeout
        self.settle = settle
        self.checks = []
        self.pages = []

    def check(self, name, passed, detail=""):
        self.checks.append({"name": name, "passed": bool(passed), "detail": detail})

    def transport_ok(self, final_url):
        return (urlsplit(final_url).scheme == urlsplit(self.origin).scheme
                and urlsplit(final_url).netloc == urlsplit(self.origin).netloc)

    def check_api(self, context):
        for path, expected in (("/api/health", 200), ("/api/projects", 401), ("/api/openapi.json", 200)):
            try:
                response = context.request.get(self.origin + path, timeout=self.timeout, max_redirects=0)
                self.check(path + " status", response.status == expected,
                           "Expected %s; received %s" % (expected, response.status))
                self.check(path + " transport", self.transport_ok(response.url), response.url)
                try:
                    payload = response.json()
                except Exception:
                    payload = None
                self.check(path + " JSON", isinstance(payload, dict),
                           "Expected a JSON object (not an HTML fallback).")
                if path == "/api/health" and isinstance(payload, dict):
                    status = str(payload.get("status", "")).lower()
                    healthy = status in {"ok", "healthy", "up", "ready", "operational"} or payload.get("ok") is True
                    self.check(path + " healthy", healthy, "status=%r; ok=%r" % (payload.get("status"), payload.get("ok")))
                if path == "/api/openapi.json" and isinstance(payload, dict):
                    paths = payload.get("paths")
                    self.check("OpenAPI document", bool(re.match(r"^3\.\d+\.\d+$", str(payload.get("openapi", ""))))
                               and isinstance(payload.get("info"), dict)
                               and isinstance(paths, dict) and bool(paths),
                               "Require OpenAPI 3.x, info, and nonempty paths.")
            except Exception as error:
                self.check(path + " request", False, str(error))

    def check_page(self, browser, path, label, width, height):
        context = browser.new_context(viewport={"width": width, "height": height},
                                      device_scale_factor=1, is_mobile=label != "desktop",
                                      has_touch=label != "desktop", service_workers="block")
        context.set_default_timeout(self.timeout)
        page = context.new_page()
        record = {"path": path, "viewport": label, "size": [width, height],
                  "console_errors": [], "page_errors": [], "failed_requests": [],
                  "http_errors": [], "blocked_mutations": [], "insecure_requests": []}

        def guard(route):
            request = route.request
            if request.method not in SAFE_METHODS:
                record["blocked_mutations"].append({"method": request.method, "url": request.url})
                route.abort("blockedbyclient")
            else:
                route.continue_()

        def console(message):
            if message.type == "error":
                # Anonymous API probes may legitimately return 401 on guarded pages.
                location = message.location.get("url", "")
                if "/api/" in location and re.search(r"\b401\b", message.text):
                    return
                record["console_errors"].append({"text": message.text, "url": location})

        def response_received(response):
            if response.status >= 400:
                if response.status == 401 and urlsplit(response.url).path.startswith("/api/"):
                    return
                record["http_errors"].append({"status": response.status, "url": response.url})

        def requested(request):
            if urlsplit(self.origin).scheme == "https" and urlsplit(request.url).scheme in {"http", "ws"}:
                record["insecure_requests"].append(request.url)

        context.route("**/*", guard)
        page.on("console", console)
        page.on("pageerror", lambda error: record["page_errors"].append(str(error)))
        page.on("requestfailed", lambda request: record["failed_requests"].append(
            {"url": request.url, "error": request.failure}))
        page.on("response", response_received)
        page.on("request", requested)
        prefix = "%s %s" % (label, path)
        try:
            response = page.goto(self.origin + path, wait_until="domcontentloaded")
            self.check(prefix + " status", response is not None and response.status == 200,
                       "Final status: %s" % (response.status if response else "no response"))
            self.check(prefix + " transport", self.transport_ok(page.url), page.url)
            page.locator("body").wait_for(state="visible")
            # A cold anonymous session can outlast the initial HTML response.
            # Wait for the route itself before checking content or taking evidence.
            if page.locator("#root").count():
                target = {"/login": "h1", "/admin": "h1", "/": "#landing-title",
                          "/project-runs": ".agent-tag,.floor-poster"}[path]
                page.locator(target).first.wait_for(state="visible")
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(self.settle)
            record["final_url"] = page.url
            body = page.locator("body").inner_text().strip()
            self.check(prefix + " content", len(body) >= 30 and not re.search(
                r"^\s*(404|not found|internal server error|application error)\b", body, re.I),
                "Visible text characters: %d" % len(body))
            self.check(prefix + " site identity", "Nexora Studio" in (page.title() + " " + body),
                       "Expected the Nexora Studio name in the title or on the page.")
            # Guarded pages can redirect to login or render a login prompt in place.
            expected = {"/login": r"sign\s*in|log\s*in|login",
                        "/admin": r"admin|sign\s*in|log\s*in|login",
                        "/project-runs": r"replay|recorded projects|shelfrelay"}
            if path in expected:
                self.check(prefix + " route content", bool(re.search(expected[path], body, re.I)),
                           "Expected route-specific text or an authentication prompt.")
            if path == "/":
                self.check(prefix + " project brief", page.locator("#landing-title").is_visible()
                           and "brief" in body.lower() and page.locator("#benefits").is_visible(),
                           "Show a clear customer benefit and a sample brief.")
                self.check(prefix + " public actions", page.locator('main a[href="/demo/login"]').first.is_visible()
                           and page.locator('a[href="/login"]').first.is_visible(),
                           "Offer the sample demo and sign-in.")
                self.check(prefix + " project examples", page.locator("#examples button").count() == 3
                           and page.locator('#examples a[download]').count() == 2,
                           "Offer the three project examples and paired source and output downloads.")
                self.check(prefix + " guided tour", page.locator('#tour video[src="/studio-tour.mp4"]').is_visible()
                           and page.locator('#tour track[src="/studio-tour.vtt"]').count() == 1
                           and page.locator('#tour option').count() == CHAPTERS,
                           "Keep the approved video, captions and chapter navigation.")
                hidden = page.locator('#architecture,#team,.full-office,.architecture-map,.team-floor,'
                                      'a[href*="architecture"],a[href*="engineering"],a[href*="swagger"],'
                                      'a[href*="planning-atlas"],a[href*="#team"],a[href="/office"]').count()
                self.check(prefix + " customer focus", not hidden and not re.search(
                           r"architecture|agent directory|workflow|service lab|swagger|review gates", body, re.I),
                           "Exclude internal diagrams, directories, simulations and technical links.")
            # Sample top, middle, and bottom: sticky sections and lazy content can overflow after scrolling.
            overflow = []
            for fraction in (0, 0.5, 1):
                page.evaluate("f => window.scrollTo(0, f*(document.documentElement.scrollHeight-innerHeight))", fraction)
                page.wait_for_timeout(min(self.settle, 250))
                metrics = page.evaluate("""() => ({width: innerWidth,
                    documentWidth: document.documentElement.scrollWidth,
                    bodyWidth: document.body.scrollWidth, scrollY})""")
                if max(metrics["documentWidth"], metrics["bodyWidth"]) > metrics["width"] + 2:
                    overflow.append(metrics)
            record["overflow"] = overflow
            self.check(prefix + " horizontal overflow", not overflow, json.dumps(overflow))
            page.evaluate("window.scrollTo({top:0,behavior:\"instant\"})")
            page.wait_for_timeout(min(self.settle, 250))
            screenshot = "%s-%s.png" % (label, path.strip("/").replace("/", "-") or "landing")
            page.screenshot(path=str(self.output / screenshot), full_page=True, timeout=self.timeout)
            record["screenshot"] = screenshot
        except Exception as error:
            self.check(prefix + " browser check", False, str(error))
            try:
                screenshot = "%s-%s-error.png" % (label, path.strip("/") or "landing")
                page.screenshot(path=str(self.output / screenshot), timeout=3000)
                record["screenshot"] = screenshot
            except Exception:
                pass
        finally:
            for key in ("page_errors", "console_errors", "failed_requests", "http_errors", "blocked_mutations", "insecure_requests"):
                self.check(prefix + " " + key.replace("_", " "), not record[key], json.dumps(record[key]))
            self.pages.append(record)
            context.close()

    def run(self, chrome_path=None, headed=False):
        try:
            with sync_playwright() as playwright:
                launch = {"headless": not headed, "args": ["--enable-unsafe-swiftshader"]}
                if chrome_path:
                    launch["executable_path"] = chrome_path
                else:
                    launch["channel"] = "chrome"
                browser = playwright.chromium.launch(**launch)
                try:
                    api_context = browser.new_context(service_workers="block", extra_http_headers={"Accept": "application/json"})
                    try:
                        self.check_api(api_context)
                    finally:
                        api_context.close()
                    for label, width, height in VIEWPORTS:
                        for path in PAGES:
                            self.check_page(browser, path, label, width, height)
                finally:
                    self.write_report()
                    browser.close()
        except Exception as error:
            self.check("Chrome launch / suite execution", False, str(error))
        return self.write_report()

    def write_report(self):
        failed = sum(not check["passed"] for check in self.checks)
        report = {"origin": self.origin, "generated_at": datetime.now(timezone.utc).isoformat(),
                  "passed": failed == 0, "total": len(self.checks), "failed": failed,
                  "checks": self.checks, "pages": self.pages,
                  "scope": "Anonymous visitors only. The browser uses read-only requests and never submits a form.",
                  "limitations": "The suite checks landing content and links. Screenshots need human review. "
                                 "Anonymous requests can return 401. Scope excludes penetration testing and complete OpenAPI validation."}
        (self.output / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
        esc = lambda value: html.escape(str(value), quote=True)
        rows = "".join("<tr><td class='%s'>%s</td><td>%s</td><td><pre>%s</pre></td></tr>" %
                       ("pass" if c["passed"] else "fail", "PASS" if c["passed"] else "FAIL",
                        esc(c["name"]), esc(c["detail"])) for c in self.checks)
        pictures = "".join("<figure><a href='%s'><img loading='lazy' src='%s' alt='%s'></a><figcaption>%s</figcaption></figure>" %
                           (esc(p["screenshot"]), esc(p["screenshot"]), esc(p["path"] + " " + p["viewport"]),
                            esc(p["path"] + " · " + p["viewport"])) for p in self.pages if p.get("screenshot"))
        document = """<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Nexora Studio — acceptance report</title><style>
body{background:#050816;color:#f4f6ff;font:15px/1.5 system-ui;margin:0;padding:24px}main{max-width:1200px;margin:auto}
h1,a{color:#c4b5fd}small{color:#67e8f9}.pass{color:#a5e7c6}.fail{color:#ff9b83}table{border-collapse:collapse;width:100%%}
td,th{border-bottom:1px solid #444;padding:8px;text-align:left;vertical-align:top}pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:0;font:inherit}
.table{overflow-x:auto}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px}
figure{margin:0}img{width:100%%;max-height:400px;object-fit:contain;object-position:top;background:#101528}figcaption{padding:8px}
@media(max-width:500px){body{padding:12px}td{padding:5px}h1{font-size:24px}}
</style><main><h1>Nexora Studio</h1><h2>Production acceptance · %s</h2><p>%s checks · %s failed</p>
<p>%s</p><small>%s</small><p>%s</p><p>%s</p><h2>Checks</h2><div class="table"><table>
<thead><tr><th>Result</th><th>Check</th><th>Evidence</th></tr></thead><tbody>%s</tbody></table></div><h2>Screenshots</h2><section>%s</section></main></html>""" % (
            "PASS" if not failed else "FAIL", len(self.checks), failed, esc(self.origin), esc(report["generated_at"]),
            esc(report["scope"]), esc(report["limitations"]), rows, pictures)
        (self.output / "report.html").write_text(document, encoding="utf-8")
        return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", default="https://studio.cuteadmoa.site")
    parser.add_argument("--output", type=Path, help="Artifact directory (default: qa/artifacts/<UTC timestamp>)")
    parser.add_argument("--chrome-path", help="Override installed Chrome binary; never downloads a browser")
    parser.add_argument("--headed", action="store_true")
    parser.add_argument("--timeout-ms", type=int, default=20000)
    parser.add_argument("--settle-ms", type=int, default=750)
    parser.add_argument("--allow-http", action="store_true", help="Localhost/loopback fixtures only")
    args = parser.parse_args()
    try:
        origin = validate_origin(args.origin, args.allow_http)
    except ValueError as error:
        parser.error(str(error))
    if args.timeout_ms <= 0 or args.settle_ms < 0:
        parser.error("Timeout must be positive and settle time must be nonnegative.")
    output = args.output or Path(__file__).parent / "artifacts" / datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    suite = Suite(origin, output, args.timeout_ms, args.settle_ms)
    report = suite.run(args.chrome_path, args.headed)
    print("%s: %d checks, %d failures. Report: %s" %
          ("PASS" if report["passed"] else "FAIL", report["total"], report["failed"], output / "report.html"))
    for check in report["checks"]:
        if not check["passed"]:
            print("FAIL %s: %s" % (check["name"], check["detail"]))
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
