"""Read-only checks of the public editor in Chrome and WebKit."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit
import json, sys

root = Path(__file__).resolve().parents[1]
origin = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5247").rstrip("/")
out = root / "qa/artifacts/service-lab"
out.mkdir(exist_ok=True, parents=True)
expected = json.loads((root/"web/public/examples/fieldwork-blueprint.json").read_text())
with sync_playwright() as p:
    for engine in ("chrome","webkit"):
        browser = p.chromium.launch(channel="chrome") if engine=="chrome" else p.webkit.launch()
        try:
            ctx = browser.new_context(service_workers="block", reduced_motion="reduce")
            errors = []
            def restrict(route):
                req = route.request
                if req.method!="GET" or urlsplit(req.url).netloc!=urlsplit(origin).netloc:
                    errors.append(req.method+" "+urlsplit(req.url).path)
                    return route.abort()
                return route.continue_()
            ctx.route("**/*", restrict)
            page = ctx.new_page()
            page.set_default_timeout(16000)
            page.on("pageerror",lambda exc:errors.append(str(exc)[:90]))
            page.on("response",lambda r:errors.append(str(r.status)) if r.status>=400 else None)
            page.goto(origin+"/engineering",wait_until="domcontentloaded")
            page.locator(".eng-validation.is-valid").wait_for()
            button = lambda name:page.get_by_role("button",name=name,exact=True)
            for w in (1440,768,390,320):
                page.set_viewport_size({"width":w,"height":900})
                for mode in ("Service builder","JSON","Map preview"):
                    button(mode).click()
                    page.wait_for_timeout(160)
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1"),(engine,w,mode)
                    assert "6 services" in page.locator(".eng-validation").inner_text()
                page.locator(".eng-toolbar").evaluate("e=>e.scrollIntoView({block:'start'})")
                page.screenshot(path=str(out/f"{engine}-{w}.png"))
            with page.expect_download() as receipt:
                button("Export JSON").click()
            exported=json.loads(Path(receipt.value.path()).read_text())
            assert exported==expected, "Export mismatched the source"
            button("JSON").click()
            area=page.locator(".eng-json")
            area.fill('{"broken":true}')
            assert button("Export JSON").is_disabled()
            assert page.locator(".eng-issues").is_visible()
            page.locator('input[aria-label="Import blueprint JSON"]').set_input_files(root/"web/public/examples/fieldwork-blueprint.json")
            page.locator(".eng-validation.is-valid").wait_for()
            button("Service builder").click()
            assert page.locator(".eng-service-card").count()==6
            assert not errors, errors
            print("PASS",engine,"4 widths, 3 views, import/export, malformed design, no writes or page errors",flush=True)
        finally:
            browser.close()
