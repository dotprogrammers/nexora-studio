"""Check Studio's public replay, recordings and download integrity without a login."""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import json

parser = ArgumentParser()
parser.add_argument("--origin", default="http://127.0.0.1:5217")
parser.add_argument("--browser", choices=["chrome","webkit"], default="chrome")
parser.add_argument("--network-timeout-ms", type=int, default=60000, help="Limit for page loads, playback startup and downloads")
args = parser.parse_args()
origin = args.origin.rstrip("/")
root = Path(__file__).resolve().parents[1]
assets = root / "web/public"
output = root / "qa/artifacts/replays" / args.browser
output.mkdir(parents=True, exist_ok=True)
runs = json.loads((root/"web/src/projectRuns.json").read_text())
errors = []
with sync_playwright() as pw:
    browser = (pw.chromium.launch(channel="chrome",args=["--enable-unsafe-swiftshader"])
               if args.browser == "chrome" else pw.webkit.launch())
    page = browser.new_page(viewport={"width":1440,"height":940}, service_workers="block")
    page.set_default_timeout(20000)
    page.set_default_navigation_timeout(args.network_timeout_ms)
    page.on("pageerror", lambda error: errors.append((str(error),error.stack)))
    page.on("requestfailed",lambda req:print("Module request failed",req.url,req.failure,flush=True)
            if req.resource_type=="script" else None)
    page.on("response",lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
    page.goto(origin+"/project-runs",wait_until="domcontentloaded")
    stage = page.locator(".team-floor")
    slider = page.locator(".run-track input")
    toggle = page.locator(".replay-toggle")
    for i,run in enumerate(runs):
        key = run["key"]
        if i:
            page.locator(".run-switch button").nth(i).click()
        expect(stage.locator("h1")).to_contain_text(run["name"])
        expect(stage).to_have_attribute("data-working","1",timeout=30000)
        toggle.click()
        expect(toggle).to_have_text("Play replay")
        expect(stage).to_have_attribute("data-motion","still")
        if not stage.locator(".floor-poster").count():
            expect(page.locator(".agent-tag[data-occupied=true]")).to_have_count(1)
            expect(page.locator(".agent-tag[data-occupied=true]")).to_contain_text("Presentation & Creative")
            stage.locator(".look-closer").click()
            expect(stage.locator(".office-stage")).to_have_attribute("data-zoom","true")
            stage.locator(".look-closer").click()
        elif args.browser=="chrome":
            raise AssertionError("Chrome must render the 3D office")
        page.evaluate("window.scrollTo(0,0)")
        if not i:
            for width in [1440,1024,768,390,320]:
                page.set_viewport_size({"width":width,"height":940})
                page.wait_for_timeout(220)
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), width
                page.screenshot(path=str(output/f"replay-{width}.jpg"),quality=85)
            page.set_viewport_size({"width":1440,"height":940})
        slider.focus()
        slider.press("Home")
        expect(stage).to_have_attribute("data-working","0")
        slider.press("End")
        expect(stage.locator(".floor-now h2")).to_have_text("Briefing and captions ready")
        expect(stage).to_have_attribute("data-working","0")
        toggle.click()
        expect(stage).to_have_attribute("data-working","1",timeout=15000)
        toggle.click()
        page.locator(".run-data summary").click()
        expect(page.locator(".run-role")).to_have_count(len(run["tasks"]))
        page.locator(".project-link").click()
        video = page.locator(".run-recording video")
        video.evaluate("async v=>{v.muted=true;v.textTracks[0].mode='showing';await v.play()}")
        # play() can resolve before the first decoded frame advances on a slow connection.
        page.wait_for_function("""() => {
          const v=document.querySelector('.run-recording video')
          return v.readyState>=2 && v.currentTime>.3 && v.querySelector('track').track.cues?.length
        }""", timeout=args.network_timeout_ms)
        opening = video.evaluate("v=>v.querySelector('track').track.cues[0].text")
        assert "Nexora Studio" in " ".join(opening.split()), (key,opening)
        obs = video.evaluate("""v=>{v.pause();return [v.currentTime,v.duration,v.textTracks[0].cues?.length]}""")
        print(args.browser,key,"playback",obs,"3D" if not stage.locator(".floor-poster").count() else "static fallback",flush=True)
        assert obs[0]>0 and 15<obs[1]<23 and obs[2]==5, obs
        links = page.locator(".run-page a[download]").evaluate_all("a=>a.map(x=>x.getAttribute('href'))")
        assert len(links)==4
        for url in links + [f"/runs/{key}.jpg"]:
            response=page.request.get(origin+url,timeout=args.network_timeout_ms)
            assert response.ok and sha256(response.body()).digest()==sha256((assets/url[1:]).read_bytes()).digest(),url
        page.evaluate("window.scrollTo(0,0)")
    page.goto(origin+"/project-runs?case=sow",wait_until="domcontentloaded")
    expect(stage.locator("h1")).to_contain_text("AtlasWalk")
    page.emulate_media(reduced_motion="reduce")
    assert page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")
    expect(toggle).to_have_text("Play replay", timeout=12000)
    expect(stage).to_have_attribute("data-motion","still")
    # Confirm the lazy 3D import has finished in both documents. Navigating
    # mid-import can cancel the request before WebKit creates the scene.
    scene = stage.locator(".agent-tag, .floor-poster").first
    scene.wait_for()
    page.reload(wait_until="domcontentloaded")
    expect(toggle).to_have_text("Play replay", timeout=12000)
    expect(stage).to_have_attribute("data-motion","still")
    expect(stage).to_have_attribute("data-working","1")
    scene.wait_for()
    browser.close()
    assert not errors, errors[:5]
    print("PASS",args.browser,"3 projects, 5 widths, 15 assets, controls and captions")
