#!/usr/bin/env python3
"""Loopback-only browser release checks for the public office and browser-only demo."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlsplit

from playwright.sync_api import sync_playwright
from full_office import DEPARTMENTS, check_building, fixture as office_fixture, image_metrics, pixels

HERE = Path(__file__).resolve().parent
ASSETS = HERE / "homepage-fixtures"
SIZES = {320: 740, 390: 844, 768: 1024, 1440: 900}
DEMO = {"/demo/login", "/demo/app", "/demo/profile", "/demo/admin"}
PUBLIC = {"/", "/office"}
DEMO_VALUES = ["user@studio.example.invalid", "StudioUserDemo!", "admin@studio.example.invalid", "StudioAdminDemo!"]
RESOURCE = re.compile(r"\.(?:js|mjs|css|woff2?|ttf|png|jpe?g|svg|ico|webp|avif|vtt|webm|mp4|json|wasm|glb|gltf)$", re.I)
# Only return a boolean from the page. Never record content, storage, passwords or error messages.
EXPOSURE = r"""allowed => {
 const text=[document.body?.innerText||'',...Array.from(document.querySelectorAll('input,textarea'),e=>e.value),
  JSON.stringify(sessionStorage),JSON.stringify(localStorage)].join('\n')
 if([...document.querySelectorAll('input[type=password]')].some(e=>e.value&&!allowed.includes(e.value)))return true
 return /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:gh[pousr]_[\w-]{18,}|github_pat_[\w-]{20,}|sk-[\w-]{18,}|AKIA[A-Z0-9]{16})\b|\bauthorization\s*:\s*bearer\s+\S{12,}|\b(?:api[_ -]?key|client[_ -]?secret|access[_ -]?token)\s*[:=]\s*[^\s,]{10,}/i.test(text)
}"""


def require(ok, message):
    if not ok:
        raise AssertionError(message)


def button(scope, name):
    return scope.get_by_role("button", name=name, exact=True)


def local_origin(value):
    parsed = urlsplit(value)
    if (parsed.scheme not in ("http", "https") or parsed.hostname not in ("127.0.0.1", "localhost", "::1")
            or parsed.username is not None or parsed.password is not None or parsed.path not in ("", "/")
            or parsed.query or parsed.fragment or not parsed.port):
        raise argparse.ArgumentTypeError("Use an explicit loopback origin with a port and no credentials or path.")
    return value.rstrip("/")


def mock(path, fault):
    if path == "/":
        return (ASSETS / "landing.html").read_text()
    if path == "/office":
        return office_fixture("partial" if fault == "partial" else "good", 29) + (ASSETS / "office.html").read_text()
    return (ASSETS / "demo.html").read_text().replace("<script>", "<script>window.fixtureFault=" + json.dumps(fault) + ";")


def protect(context, args, demo, case):
    def blocked(reason, route):
        case["errors"].append(reason)
        route.abort("blockedbyclient")

    def intercept(route):
        req = route.request
        url = urlsplit(req.url)
        path = unquote(url.path)
        if req.method != "GET":
            return blocked("blocked non-GET request", route)
        if not req.url.startswith(args.origin + "/") or url.username or url.password:
            return blocked("blocked cross-origin request", route)
        if any(key in req.headers for key in ("authorization", "proxy-authorization", "x-api-key")):
            return blocked("blocked credential-bearing request", route)
        if re.search(r"(?:password|token|secret|api[_-]?key)=", url.query, re.I):
            return blocked("blocked confidential query parameter", route)
        if path == "/api" or path.startswith("/api/"):
            if demo or path != "/api/site":
                return blocked("blocked demo API request" if demo else "blocked private API request", route)
        elif req.is_navigation_request():
            if path not in (DEMO if demo else PUBLIC):
                return blocked("blocked private or unrelated navigation", route)
        elif req.resource_type == "fetch" and req.url == args.origin + "/":
            # ReleaseNotice compares the public entry filename when a browser picker returns focus.
            pass
        elif not RESOURCE.search(path) or re.match(r"^/(?:admin|app|login|profile|storage)(/|$)", path):
            return blocked("blocked non-public resource", route)
        if args.fixture:
            if req.is_navigation_request():
                return route.fulfill(content_type="text/html; charset=utf-8", body=mock(path, args.fixture))
            return route.fulfill(status=204)
        # Keep redirects in the same allowlist. A local server must never forward a probe elsewhere.
        try:
            response = route.fetch(max_redirects=0, timeout=20000)
        except Exception:
            return blocked("local resource failed", route)
        if 300 <= response.status < 400:
            return blocked("blocked HTTP redirect", route)
        # A handled route cannot be aborted a second time.
        route.fulfill(response=response)

    context.route(re.compile(r"^https?://", re.I), intercept)
    context.route_web_socket("**/*", lambda ws: (case["errors"].append("blocked WebSocket"), ws.close()))
    context.on("page", lambda _: case["errors"].append("unexpected popup"))
    context.on("response", lambda r: case["errors"].append("HTTP " + str(r.status)) if r.status >= 400 else None)
    context.on("requestfailed", lambda r: case["errors"].append("failed resource") if
               (r.failure or "").lower().find("aborted") == -1 else None)


class Probe:
    def __init__(self, page, args, case):
        self.p, self.a, self.case = page, args, case
        self.prefix = f"{case['browser']}-{case['width']}-{case['route']}"
        self.step = "navigation"
        page.set_default_timeout(25000)
        page.set_default_navigation_timeout(45000)
        page.on("pageerror", lambda _: case["errors"].append("uncaught script error"))
        page.on("console", lambda msg: case["errors"].append("console error") if msg.type == "error" else None)
        page.on("dialog", lambda d: d.accept() if d.type == "confirm" and "reset" in d.message.lower() else d.dismiss())

    def check(self, condition, name):
        require(condition, name)
        self.case["checks"].append(name)

    def goto(self, path):
        self.step = "load " + path
        self.p.goto(self.a.origin + path, wait_until="domcontentloaded", timeout=35000)

    def at(self, path):
        self.step = "wait for " + path
        self.p.wait_for_url(self.a.origin + path, wait_until="domcontentloaded")
        self.check(urlsplit(self.p.url).path == path, "navigated to " + path)

    def screen(self, name):
        self.step = name
        page = self.p
        page.wait_for_timeout(120)
        self.check(not page.evaluate(EXPOSURE, DEMO_VALUES), name + " safe display and browser state")
        require(not self.case["errors"], "stopped before screenshot after browser or network error")
        if self.case["route"] == "demo":
            # Only local prompt attachments are supported. All demo API calls and writes stay blocked.
            self.check(not page.locator('a[href^="/app"],a[href^="/admin"],a[href^="/profile"],a[href^="/login"],'
                                        'input[type=file]:not(#project-details .pc-attach input[aria-label="Attach files"]),'
                                        'form[action^="/api/"]').count(), name + " no private links/uploads")
        shot = self.prefix + "-" + name + ".png"
        self.step = "capture " + name
        page.screenshot(path=str(self.a.output / shot), timeout=60000)
        self.case["screenshots"].append(shot)
        clipped = page.evaluate("""() => {
          let bad=Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)>innerWidth+2;
          for (const e of document.querySelectorAll('select,button,input:not([type=hidden]),[role=combobox],dialog[open],[role=listbox],nav.open')) {
            const b=e.getBoundingClientRect(),s=getComputedStyle(e);
            if(!b.width||!b.height||s.visibility==='hidden'||s.opacity==='0'||b.bottom<0||b.top>innerHeight)continue;
            // Offscreen floors in the horizontal picker are reachable by scrolling the rail.
            const rail=e.closest('.fo-storeys,.fo-elevator');
            const bounds=rail?.getBoundingClientRect()||b;
            if(bounds.x < -2 || bounds.right > innerWidth+2)bad=true;
            if(e.matches('dialog[open],nav.open,[role=listbox]') && (b.top< -2 || b.bottom>innerHeight+2))bad=true
          }return bad
        }""")
        self.check(not clipped, name + " fits viewport")

    def choose(self, control, purpose):
        self.step = purpose
        control.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
        self.check(control.is_visible() and control.is_enabled(), purpose + " visible and enabled")
        control.focus()
        self.check(control.evaluate("e=>document.activeElement===e"), purpose + " keyboard focus")
        if control.evaluate("e=>e.tagName==='SELECT'"):
            self.check(control.locator("option").count() > 1, purpose + " offers choices")
            old = control.input_value()
            control.press("ArrowDown")
            control.press("Tab")
            # WebKit may delegate native picker selection to the operating system.
            control.select_option(index=1)
            self.check(control.input_value() != old, purpose + " changed selected option")
            self.case["manual"].append("Native OS picker painting on hardware")
        else:
            control.press("Enter")
            popup = self.p.get_by_role("listbox").last
            popup.wait_for()
            self.screen(purpose + "-options")
            self.p.keyboard.press("Escape")
            popup.wait_for(state="hidden")
            control.press("Enter")
            self.p.keyboard.press("ArrowDown")
            self.p.keyboard.press("Enter")
            popup.wait_for(state="hidden")

    def directory(self, label):
        self.step = "filter and page " + label
        records = self.p.get_by_role("region", name=label, exact=True)
        records.wait_for()
        status = records.locator(".results [role=status]").first

        def interval():
            match = re.match(r"(\d+)\s*[–-]\s*(\d+)\s+of\s+(\d+)", status.inner_text().replace(",", ""))
            return tuple(map(int, match.groups())) if match else (0, 0, 0)

        def rows():
            return records.evaluate("""e=>Array.from(e.querySelectorAll('.workspace-list>button,.task,.event,li'))
                                      .map(r=>r.innerText).join('|')""")

        self.p.wait_for_function("""label=>[...document.querySelectorAll('[role=region]')].some(e=>
           e.getAttribute('aria-label')===label && /of [1-9]/.test(e.querySelector('.results [role=status]')?.textContent))""", arg=label)
        start, end, count = interval()
        initial = rows()
        self.check(start == 1 and count > end and initial, label + " contains multiple populated pages")
        next_page = button(records, "Next " + label + " page")
        next_page.focus()
        next_page.press("Enter")
        self.check(interval()[0] == end + 1 and rows() != initial, label + " keyboard next page")
        button(records, "Previous " + label + " page").click()
        self.check(interval()[0] == 1 and rows() == initial, label + " previous page restores records")
        size = records.get_by_label(label + " rows per page", exact=True)
        self.choose(size, label + "-size")
        self.check(interval()[1] > end, label + " expands page size")
        group = records.locator(".tools").get_by_role("combobox").first
        self.choose(group, label + "-filter")
        self.check(0 < interval()[2] < count and interval()[0] == 1, label + " dropdown narrows data")
        search = records.get_by_role("searchbox")
        search.fill("qa-no-such-record-2187")
        self.check(interval() == (0, 0, 0) and not rows(), label + " empty search removes rows")
        button(records, "Reset").click()
        self.check(interval()[2] == count and search.input_value() == "", label + " reset restores results")
        self.screen(label.replace(" ", "-").lower())

    def home(self, path):
        self.goto(path)
        self.at(path)
        p = self.p
        if path == "/":
            self.step = "customer homepage"
            p.locator("#landing-title").wait_for()
            self.check(p.locator('#benefits').is_visible() and p.locator('main a[href="/demo/login"]').first.is_visible(),
                       "clear benefits and demo action")
            self.check(not p.locator('.full-office,#team,#architecture,.arch-gate,a[href*="swagger"],'
                                     'a[href*="architecture"],a[href*="engineering"]').count(), "no technical sections")
            self.check(p.locator('#tour video[src="/studio-tour.mp4"]').count() == 1, "tour retained")
            self.screen("overview")
            choices = p.locator('#examples button')
            self.check(choices.count() == 3, "three sample projects")
            for i, key in enumerate(("sow", "prd", "sop")):
                choices.nth(i).click()
                self.check(choices.nth(i).get_attribute("aria-pressed") == "true" and
                           p.locator('#examples a[download][href="/runs/' + key + '.zip"]').count() == 1,
                           "matching sample " + key)
            self.screen("examples")
            return
        hero = p.locator(".full-office")
        canvas = hero.locator("canvas[data-people][data-working]")
        self.step = "WebGL office ready"
        canvas.wait_for(timeout=35000)
        hero.locator(".fo-badge").first.wait_for(timeout=20000)
        self.check(hero.count() == 1 and hero.locator("canvas").count() == 1 and
                   not p.locator(".team-floor,.floor-return,.fo-working").count() and
                   not button(p, "Working view").count(), "single full office without legacy switch")
        canvas.scroll_into_view_if_needed()
        p.wait_for_timeout(450)
        state = hero.evaluate("""e=>{
          const c=e.querySelector('canvas'),gl=c.getContext('webgl2')||c.getContext('webgl');
          const badges=[...e.querySelectorAll('.fo-badge[data-employee]')].filter(b=>b.getClientRects().length);
          return {webgl:!!gl&&!gl.isContextLost()&&gl.drawingBufferWidth>100&&gl.drawingBufferHeight>100,
            people:c.dataset.people,working:c.dataset.working,ids:badges.map(b=>b.dataset.employee),
            active:badges.filter(b=>b.dataset.status==='Active').length,
            rooms:[...e.querySelectorAll('.fo-sign')].filter(b=>b.getClientRects().length).map(b=>b.textContent.trim())}
        }""")
        self.case["office"] = state
        self.check(state["webgl"] and state["people"] == "29" and len(state["ids"]) == len(set(state["ids"])) == 29
                   and state["ids"].count("connector-agent") == 1, "29 distinct visible people including one Connector")
        self.check(len(state["rooms"]) == 7 and set(state["rooms"]) == DEPARTMENTS, "all seven departments")
        self.check(state["working"] == str(state["active"]), "active-only counter matches badges")
        self.screen("overview")
        metrics = self.case["pixels"] = image_metrics(pixels(canvas))
        self.check(metrics["detailed_tiles"] >= 8 and metrics["columns"] >= 4 and metrics["colors"] >= 40,
                   "nonblank WebGL scene behind the overlay")
        self.step = "camera controls"
        def camera(key):
            hero.locator('[data-camera="' + key + '"]').click()
            p.wait_for_timeout(300 if self.case["width"] < 1440 else 1100)
        camera("zoomIn")
        zoom = float(hero.get_attribute("data-zoom"))
        camera("zoomOut")
        self.check(zoom > 1 and float(hero.get_attribute("data-zoom")) < zoom, "camera zoom controls")
        camera("rotateRight")
        self.check(abs(float(hero.get_attribute("data-rotation"))) > 1, "camera orbit")
        camera("reset")
        self.check(abs(float(hero.get_attribute("data-rotation"))) < 1 and
                   abs(float(hero.get_attribute("data-zoom")) - 1) < .01, "camera reset")
        if self.a.fixture:
            # The synthetic runner fixture models just two department stops.
            camera("walkStart")
            stop = hero.locator(".fo-stops strong")
            first = stop.inner_text()
            camera("walkNext")
            self.check(first in DEPARTMENTS and stop.inner_text() in DEPARTMENTS and stop.inner_text() != first,
                       "fixture changes departments")
            camera("walkStop")
        else:
            self.step = "building navigation"
            check_building(p, hero, lambda name, condition: self.check(condition, name), self.screen)
        p.wait_for_function("()=>document.querySelector('.full-office canvas')?.dataset.people==='29'")
        self.step = "roster filters"
        button(hero, "Team roster").click()
        drawer = hero.locator(".fo-drawer")
        drawer.wait_for()
        search = drawer.get_by_role("searchbox")
        seats = drawer.locator("[data-seat-id]:visible")
        search.fill("Connector")
        self.check(0 < seats.count() < 29 and drawer.locator('[data-seat-id="connector-agent"]:visible').count() == 1,
                   "roster search includes Connector and narrows results")
        search.fill("")
        group = drawer.get_by_role("combobox", name=re.compile("department", re.I)).first
        self.choose(group, "roster-department")
        self.check(seats.count() > 0 and seats.evaluate_all("""rows=>new Set(rows.map(e=>
             e.closest('[data-department]')?.dataset.department)).size===1"""), "one department after filtering")
        choice = seats.last
        choice.focus()
        choice.press("Enter")
        self.check(choice.get_attribute("aria-pressed") == "true", "keyboard roster selection")
        self.screen("roster")
        button(drawer, "Reset roster filters").click()
        self.check(seats.count() == 29, "reset restores the full roster")
        size = drawer.get_by_label("Employees per page", exact=True)
        self.choose(size, "roster-size")
        page_one = seats.evaluate_all("all=>all.map(e=>e.dataset.seatId)")
        button(drawer, "Next roster page").click()
        page_two = seats.evaluate_all("all=>all.map(e=>e.dataset.seatId)")
        self.check(len(page_one) == len(page_two) == 5 and not set(page_one) & set(page_two), "roster pagination")
        button(drawer, "Previous roster page").click()
        self.check(seats.evaluate_all("all=>all.map(e=>e.dataset.seatId)") == page_one, "previous roster page")
        self.screen("roster-paged")
        p.keyboard.press("Escape")
        drawer.wait_for(state="hidden")
        self.check(not drawer.is_visible(), "Escape closes roster")

    def profile(self):
        self.step = "local profile navigation"
        menu = self.p.locator('button[aria-controls="dash-nav"],button[aria-label="Toggle menu"]')
        if menu.is_visible():
            menu.focus()
            menu.press("Enter")
            self.screen("menu-" + urlsplit(self.p.url).path.split("/")[-1])
            self.p.keyboard.press("Escape")
            self.check(menu.get_attribute("aria-expanded") == "false" and menu.evaluate("e=>document.activeElement===e"),
                       "Escape closes menu and restores focus")
            self.step = "reopen navigation menu"
            menu.press("Enter")
        self.step = "activate profile link"
        self.p.locator('a[href="/demo/profile"]:visible').first.press("Enter")
        self.at("/demo/profile")
        name = self.p.locator('input[name="name"]').first
        name.wait_for()
        self.screen("profile")
        return name

    def login(self, role):
        self.step = "quick login " + role
        target = button(self.p, "Demo " + role)
        target.wait_for()
        target.focus()
        target.press("Enter")
        self.at("/demo/" + ("app" if role == "user" else "admin"))
        self.p.locator(".demo-banner").wait_for()

    def leave(self):
        self.step = "exit demo"
        button(self.p, "Exit demo").press("Enter")
        self.at("/demo/login")
        button(self.p, "Demo user").wait_for()
        self.goto("/demo/app")
        button(self.p, "Demo user").wait_for()
        self.check(not self.p.get_by_role("region", name="Projects", exact=True).count(), "logout clears project access")
        if urlsplit(self.p.url).path != "/demo/login":
            self.goto("/demo/login")
        # Wait for the lazy entry and styles before the next case tears down this page.
        button(self.p, "Demo user").wait_for()
        self.p.evaluate("document.fonts.ready")

    def demo(self):
        p = self.p
        self.goto("/demo/login")
        button(p, "Demo user").wait_for()
        displayed = p.locator(".demo-access code").all_text_contents()
        self.check(sorted(displayed) == sorted(DEMO_VALUES), "exact public fictional credentials only")
        self.check(button(p, "Demo user").count() == button(p, "Demo admin").count() == 1, "exact quick login buttons")
        self.screen("login")
        self.login("user")
        self.directory("Projects")
        name = self.profile()
        original = name.input_value()
        self.step = "synthetic profile change"
        name.fill("QA Example 2187")
        button(p, "Save profile").click()
        p.get_by_text(re.compile("profile saved|saved successfully", re.I)).first.wait_for()
        self.check(name.input_value() == "QA Example 2187", "local synthetic edit acknowledged")
        self.step = "reset local demo"
        button(p, "Reset demo").click()
        p.wait_for_timeout(500)
        if button(p, "Demo user").is_visible():
            self.login("user")
        reset_name = (p.locator('input[name="name"]').first if urlsplit(p.url).path == "/demo/profile"
                      else self.profile())
        self.check(reset_name.input_value() == original, "reset restores original synthetic profile")
        self.goto("/demo/admin")
        self.step = "deny demo user admin access"
        p.wait_for_function("""()=>location.pathname==='/demo/app'||/access required|not authorized|access denied|administrator only|permission denied|demo administrator/i.test(document.body.innerText)""")
        self.check(not p.locator('#members,#reports,[aria-label="Members"],[aria-label="Project activity"]').count(),
                   "demo user cannot access admin records")
        self.goto("/demo/app")
        self.leave()
        self.login("admin")
        self.directory("Members")
        self.directory("Project activity")
        self.leave()


def run(args):
    args.output.mkdir(parents=True, exist_ok=False)
    engines = ["chrome", "webkit"] if args.browser == "both" else [args.browser]
    widths = args.width or list(SIZES)
    routes = {"all": ["home", "office", "demo"], "home": ["home", "office"], "demo": ["demo"]}[args.scope]
    report = {"source": "synthetic/" + args.fixture if args.fixture else "loopback", "cases": [],
              "omitted_engines": sorted(set(("chrome", "webkit")) - set(engines)),
              "omitted_widths": sorted(set(SIZES) - set(widths)),
              "omitted_routes": sorted({"home", "office", "demo"} - set(routes)),
              "manual": ["Visual fidelity of each 3D model", "Physical Safari and native OS picker appearance"]}

    def save(final=False):
        report["finished"] = final
        report["passed"] = final and all(c["checks"] and not c["errors"] for c in report["cases"])
        report["complete_matrix"] = final and len(report["cases"]) == len(SIZES) * 3 * 2
        report["release_candidate"] = bool(not args.fixture and report["passed"] and report["complete_matrix"])
        (args.output / "result.json").write_text(json.dumps(report, indent=2) + "\n")

    save()
    with sync_playwright() as pw:
        for engine in engines:
            try:
                browser = (pw.webkit.launch() if engine == "webkit" else
                           pw.chromium.launch(channel="chrome", args=["--enable-unsafe-swiftshader",
                               "--disable-background-timer-throttling", "--disable-renderer-backgrounding",
                               "--disable-backgrounding-occluded-windows"]))
            except Exception:
                report["cases"].append({"browser": engine, "checks": [], "errors": ["browser launch failed"]})
                continue
            for width in widths:
                for route in routes:
                    case = {"browser": engine, "width": width, "route": route, "checks": [], "errors": [],
                            "manual": [], "screenshots": []}
                    report["cases"].append(case)
                    context, probe = None, None
                    try:
                        context = browser.new_context(viewport={"width": width, "height": SIZES[width]},
                            reduced_motion="reduce" if width < 1440 else "no-preference",
                            service_workers="block", is_mobile=width < 1000, has_touch=width < 1000,
                            accept_downloads=False)
                        page = context.new_page()
                        protect(context, args, route == "demo", case)
                        probe = Probe(page, args, case)
                        if route == "demo":
                            probe.demo()
                        else:
                            probe.home("/" if route == "home" else "/office")
                        page.wait_for_timeout(150)
                    except AssertionError as exc:
                        case["errors"].append(str(exc))
                    except Exception as exc:
                        case["errors"].append(type(exc).__name__ + " during " + (probe.step if probe else "browser setup"))
                    finally:
                        if context:
                            context.close()
                        if case["errors"]:
                            case["stopped_at"] = probe.step if probe else "browser setup"
                            case["manual"].append("Remaining steps after the first failed checkpoint")
                        case["manual"] = sorted(set(case["manual"]))
                        save()
                    print(engine, width, route, len(case["checks"]), "checks", case["errors"] or "PASS", flush=True)
            browser.close()
    save(True)
    print("PASS" if report["passed"] else "FAIL", report["source"], args.output / "result.json")
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--origin", type=local_origin, help="Local static preview, e.g. http://127.0.0.1:4173")
    source.add_argument("--fixture", choices=["good", "partial", "request", "exposure"])
    parser.add_argument("--browser", choices=["chrome", "webkit", "both"], default="both")
    parser.add_argument("--width", type=int, choices=list(SIZES), action="append")
    parser.add_argument("--scope", choices=["home", "demo", "all"], default="all")
    parser.add_argument("--output", type=Path, default=HERE / "artifacts" /
                        datetime.now(timezone.utc).strftime("homepage-demo-%Y%m%dT%H%M%S%fZ"))
    config = parser.parse_args()
    if config.fixture:
        config.origin = "https://studio-qa.invalid"
    if config.width:
        config.width = list(dict.fromkeys(config.width))
    if config.output.exists():
        parser.error("Choose a new output directory")
    sys.exit(run(config))
