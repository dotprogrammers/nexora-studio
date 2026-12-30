"""Read-only browser checks for the Studio public full-office hero."""
import argparse
import io
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from PIL import Image, ImageChops
from playwright.sync_api import expect, sync_playwright

from acceptance import validate_origin

ROOT = Path(__file__).resolve().parents[1]
DEPARTMENTS = {"Direction", "Engineering", "Assurance", "Creative", "Growth", "Publishing", "Knowledge"}
SPECIALISTS = {"graphic-designer-agent", "social-media-marketing-agent", "content-creator-agent",
               "content-planner-agent", "google-play-publisher-agent", "app-store-publisher-agent"}
FIXTURE = "https://office-fixture.invalid"
VIEWPORTS = [(1440, 900, "no-preference"), (320, 740, "reduce")]
CANVAS = ".full-office canvas[data-people][data-working]"
# Exclude DOM badges, menus and text from image analysis. The page remains intact.
ISOLATE = "body * { visibility:hidden!important } " + CANVAS + " {visibility:visible!important}"


def fixture(mode, count):
    """Small synthetic scene, fulfilled by Playwright with no network server."""
    total = count - (mode == "partial")
    roster = [{"id": "connector-agent" if not i else "seat-%d" % i,
               "name": "Connector" if not i else "Specialist %d" % i,
               "department": sorted(DEPARTMENTS)[i % len(DEPARTMENTS)],
               "status": "Active" if i < 4 else "Idle"} for i in range(total)]
    for person, specialist_id in zip(roster[-6:], sorted(SPECIALISTS)):
        person["id"] = specialist_id
    return """<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
    <style>body{margin:0;background:#191919;color:white}canvas{width:100%;display:block}
    button{padding:6px}button[aria-pressed=true]{background:#7C3AED}</style>
    <section class="full-office"><canvas width="800" height="470"></canvas>
    <div class="fo-counts"><b></b><b></b><b></b></div>
    <svg class="fo-leaders" width="0" height="0"></svg>
    <div id="tags"></div><div id="roster" class="fo-roster"></div>
    <div class="fo-inspect"><h2>Connector</h2><div class="fo-skills"><span>Demo skill</span></div>
    <button class="fo-parent">Reports to Connector</button></div>
    <button aria-label="Focus" id="focusBtn">Focus</button></section>
    <script>
    const people=ROSTER, mode=MODE, hero=document.querySelector('section'),
      c=document.querySelector('canvas'),gl=c.getContext('webgl2'),
      reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(reduced) for(const p of people) if(p.status==='Active')p.status='Paused';
    const working=people.filter(p=>p.status==='Active').length;
    c.dataset.people=people.length; c.dataset.working=mode==='status'?working+1:working;
    hero.dataset.reducedMotion=String(reduced);hero.dataset.playback=reduced?'paused':'running';
    const rooms=new Set(people.map(p=>p.department));
    people.forEach((p,i)=>{
      const line=document.createElementNS('http://www.w3.org/2000/svg','line');
      line.setAttribute('x2',(i%6+.5)*c.clientWidth/6);
      line.setAttribute('y2',(Math.floor(i/6)+.5)*c.clientHeight/Math.ceil(people.length/6));
      document.querySelector('.fo-leaders').appendChild(line)
    });
    document.querySelectorAll('.fo-counts b').forEach((b,i)=>b.textContent=[working,people.length,rooms.size][i]);
    for(const room of rooms){
      const group=document.createElement('section');group.dataset.department=room;roster.appendChild(group);
      const sign=document.createElement('span');sign.className='fo-sign';sign.textContent=room;tags.appendChild(sign);
      for(const person of people.filter(p=>p.department===room)){
        const row=document.createElement('button'),badge=document.createElement('button');
        row.dataset.seatId=badge.dataset.employee=person.id;badge.className='fo-badge';
        badge.dataset.status=person.status;badge.textContent=person.id;
        row.innerHTML='<span class="fo-name">'+person.name+'</span><span data-status="'+person.status+'">'+person.status+'</span>';
        if(people.indexOf(person)>=people.length-6)row.dataset.parentId='connector-agent';
        for(const b of [row,badge]){
          b.setAttribute('aria-pressed',String(person===people[0]));
          b.onclick=()=>{for(const item of hero.querySelectorAll('[aria-pressed]'))
            item.setAttribute('aria-pressed',String(item===row||item===badge));
            document.querySelector('.fo-inspect h2').textContent=person.name};
        }
        group.appendChild(row);tags.appendChild(badge)
      }
    }
    focusBtn.onclick=()=>hero.classList.add('fo-expanded');
    document.addEventListener('keydown',event=>{if(event.key==='Escape')hero.classList.remove('fo-expanded')});
    function paint(t){
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0,0,c.width,c.height);gl.clearColor(.08,.09,.1,1);gl.clear(gl.COLOR_BUFFER_BIT);
      if(mode!=='blank')people.forEach((p,i)=>{
        const x=i%6*130+15,y=Math.floor(i/6)*85+22;
        gl.scissor(x,y,96,65);gl.clearColor(.15+i%6*.13,.22+i%5*.14,.4,1);gl.clear(gl.COLOR_BUFFER_BIT);
        gl.scissor(x+29+Math.round(Math.sin(t/230)*18),y+15,25,28);
        gl.clearColor(1,.5,.12,1);gl.clear(gl.COLOR_BUFFER_BIT);
      });
      if(!reduced&&mode!=='frozen')requestAnimationFrame(paint)
    }paint(0);
    </script>""".replace("ROSTER", json.dumps(roster)).replace("MODE", json.dumps(mode))


def pixels(canvas):
    """Read composited pixels, including WebGL contexts with preserveDrawingBuffer=false."""
    png = canvas.screenshot(style=ISOLATE, timeout=20000)
    return Image.open(io.BytesIO(png)).convert("RGB").resize((256, 160))


def image_metrics(frame):
    # A flat clear colour, a single loading icon, and a tiny scene all fail.
    gray = frame.convert("L")
    tiles = []
    for y in range(0, 160, 40):
        for x in range(0, 256, 32):
            lo, hi = gray.crop((x, y, x + 32, y + 40)).getextrema()
            if hi - lo >= 18:
                tiles.append((x // 32, y // 40))
    return {"detailed_tiles": len(tiles), "columns": len({x for x, _ in tiles}),
            "rows": len({y for _, y in tiles}), "colors": len(set(frame.getdata()))}


def scene_snapshot(hero):
    return hero.evaluate("""root => {
      const canvas = root.querySelector('canvas[data-people][data-working]');
      const box = canvas.getBoundingClientRect(), gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      const all = css => [...root.querySelectorAll(css)];
      const visible = e => !!e.getClientRects().length && getComputedStyle(e).visibility!=='hidden';
      const rows = all('.fo-roster button[data-seat-id]').map((e,index) => ({
        id:e.dataset.seatId, index, status:e.querySelector('[data-status]')?.dataset.status,
        department:e.closest('[data-department]')?.dataset.department, parent:e.dataset.parentId,
        name:e.querySelector('.fo-name')?.firstChild?.textContent.trim(), selected:e.getAttribute('aria-pressed'),
        visible:visible(e)&&!e.disabled
      }));
      const badges=all('.fo-badge[data-employee]').filter(visible).map(e=>({
        id:e.dataset.employee,status:e.dataset.status,selected:e.getAttribute('aria-pressed')
      }));
      return {people:canvas.dataset.people,working:canvas.dataset.working,webgl:!!gl&&!gl.isContextLost(),
        reduced:root.dataset.reducedMotion, playback:root.dataset.playback, badges,
        signs:all('.fo-sign').filter(visible).map(e=>e.textContent.trim()),
        heads:all('.fo-leaders line').map(e=>[e.x2.baseVal.value,e.y2.baseVal.value]),
        counters:all('.fo-counts b').map(e=>Number(e.textContent)),
        buffer:[gl?.drawingBufferWidth||0,gl?.drawingBufferHeight||0],width:box.width,height:box.height,
        left:box.left,right:box.right,viewport:innerWidth,
        rows,overflow:Math.max(document.body.scrollWidth,
        document.documentElement.scrollWidth)-innerWidth};
    }""")


def check_building(page, hero, check, capture):
    """Exercise the real scene through the same controls in both browser suites."""
    def camera(action):
        hero.locator(f'[data-camera="{action}"]').click()

    def stop(name):
        expect(hero.locator(".fo-stops strong")).to_have_text(name, timeout=20000)

    canvas = hero.locator("canvas[data-people]")
    picker = hero.locator(".fo-storeys")
    levels = picker.locator("[data-level]").evaluate_all("rows => rows.map(row => row.dataset.level)")
    check("roof, numbered floors and ground in descending order",
          len(levels) >= 7 and levels == ["R"] + [str(n) for n in range(len(levels) - 2, 0, -1)] + ["G"])
    ground = picker.locator('[data-level="G"]')
    ground.click()
    expect(hero).to_have_attribute("data-mode", "level", timeout=15000)
    expect(canvas).to_have_attribute("data-level", "G")
    expect(hero.locator('.fo-room-sign[data-room="cafe"]')).to_be_visible(timeout=15000)
    check("ground floor has room labels without department signs",
          ground.get_attribute("aria-pressed") == "true" and not hero.locator(".fo-sign").count())
    rooms = hero.get_by_role("button", name="Rooms", exact=True)
    directory = hero.get_by_role("dialog", name="Room directory")
    rooms.click()
    search = directory.get_by_role("searchbox")
    expect(search).to_be_focused()
    names = directory.locator("[data-room]").all_text_contents()
    check("room directory groups the tour stops by floor", directory.locator("h3").count() == len(levels)
          and names[:3] == ["Main gate", "Forecourt", "Grand hall"] and names[-1] == "Sky terrace"
          and DEPARTMENTS <= set(names) and {"CEO office", "Server hall", "Coffee lounge", "Gaming arena"} <= set(names))
    games_floor = directory.locator('section:has([data-room="gaming"])').get_attribute("data-level")
    search.press("0")
    expect(hero).to_have_attribute("data-mode", "level")
    page.keyboard.press("Escape")
    expect(directory).to_be_hidden()
    expect(rooms).to_be_focused()
    rooms.click()
    search.fill("CEO")
    expect(directory.locator("[data-room]")).to_have_count(1)
    directory.get_by_role("button", name="CEO office", exact=True).click()
    stop("CEO office")
    check("search opens a guided room visit", not directory.is_visible() and hero.get_attribute("data-mode") == "tour")
    camera("walkStop")
    expect(hero).to_have_attribute("data-mode", "building", timeout=15000)
    camera("walkStart")
    stop("Main gate")
    check("walkthrough starts at the main gate", hero.get_attribute("data-walkthrough") == "true"
          and canvas.get_attribute("data-room") == "gate")
    if hero.get_attribute("data-reduced-motion") == "false":
        camera("walkPause")
        expect(hero.locator('[data-camera="walkPlay"]')).to_be_enabled()
        camera("walkPlay")
        expect(hero.locator('[data-camera="walkPause"]')).to_be_enabled()
        check("automatic walkthrough resumes", hero.get_attribute("data-mode") == "tour")
    camera("walkNext")
    stop("Forecourt")
    check("next stop shows the forecourt description", "fountain" in hero.locator(".fo-caption").inner_text().lower())
    # The room name updates at departure. Let the view catch up for the screenshot.
    if hero.get_attribute("data-reduced-motion") == "false":
        page.wait_for_timeout(1200)
    capture("walkthrough")
    camera("walkPrev")
    stop("Main gate")
    check("walkthrough returns to the main gate", hero.locator('[data-camera="walkPrev"]').is_disabled())
    camera("walkStop")
    expect(hero).to_have_attribute("data-mode", "building", timeout=15000)
    camera("freeStart")
    floor_map = hero.locator(".fo-map")
    expect(floor_map).to_be_visible(timeout=15000)
    check("walk freely opens the map", hero.get_attribute("data-mode") == "walk" and floor_map.locator(".fo-map-plan svg").count() == 1)
    hero.get_by_role("button", name="Hide map").click()
    expect(floor_map.locator(".fo-map-plan")).to_be_hidden()
    hero.get_by_role("button", name="Show map").click()
    expect(floor_map.locator(".fo-map-plan")).to_be_visible()
    if hero.get_attribute("data-reduced-motion") == "true":
        # The reduced-motion ride changes floors without waiting for the car.
        picker.locator(f'[data-level="{games_floor}"]').click()
        expect(canvas).to_have_attribute("data-level", games_floor, timeout=15000)
        expect(hero.locator(".fo-elevator")).to_be_visible()
        floor_map.get_by_role("button", name="Walk to Gaming arena", exact=True).click()
        expect(canvas).to_have_attribute("data-room", "gaming", timeout=15000)
        check("elevator and map reach the gaming arena", hero.get_attribute("data-mode") == "walk")
    else:
        page.wait_for_timeout(2200)
    capture("free-walk")
    page.keyboard.press("Escape")
    expect(floor_map).to_be_hidden()
    check("Escape leaves free walk", hero.get_attribute("data-mode") != "walk")
    camera("reset")


def check_access(page, hero, check):
    """The keyboard names the person it opens, and a new motion setting stops a running tour."""
    canvas = hero.locator("canvas[data-people]")
    floors = hero.locator(".fo-storeys")
    people = lambda: hero.locator(".fo-badge[data-employee]").evaluate_all("tags => tags.map(tag => tag.dataset.employee)")
    named = []
    for floor in ("1", "2"):
        floors.locator(f'[data-level="{floor}"]').click()
        expect(canvas).to_have_attribute("data-level", floor, timeout=15000)
        expect(canvas).to_have_attribute("data-still", "true", timeout=15000)
        canvas.focus()
        name = canvas.get_attribute("aria-description").split(",")[0]
        page.keyboard.press("Enter")
        chosen = hero.locator('.fo-badge[aria-pressed="true"]')
        expect(chosen).to_have_count(1)
        person = chosen.get_attribute("data-employee")
        row = hero.locator(f'.fo-roster [data-seat-id="{person}"] .fo-name').evaluate("item => item.firstChild.textContent.trim()")
        named.append([floor, name, row, person in people()])
        drawer = hero.locator("dialog.fo-drawer")
        if drawer.is_visible():
            page.keyboard.press("Escape")
            drawer.wait_for(state="hidden")
    check("keyboard opens the person it names on every floor", all(name == row and seen for _, name, row, seen in named), named)
    hero.locator('[data-camera="reset"]').click()
    if hero.get_attribute("data-reduced-motion") == "true":
        return
    hero.locator('[data-camera="walkStart"]').click()
    expect(canvas).to_have_attribute("data-room", "gate", timeout=20000)
    expect(canvas).to_have_attribute("data-still", "true", timeout=20000)
    page.emulate_media(reduced_motion="reduce")
    expect(hero).to_have_attribute("data-reduced-motion", "true")
    page.wait_for_timeout(700)
    first = pixels(canvas)
    page.wait_for_timeout(900)
    moved = sum(ImageChops.difference(first, pixels(canvas)).convert("L").histogram()[6:])
    check("reduced motion stops a running tour", moved <= 3 and canvas.get_attribute("data-room") == "gate", moved)
    page.emulate_media(reduced_motion="no-preference")
    expect(hero).to_have_attribute("data-reduced-motion", "false")
    hero.locator('[data-camera="walkStop"]').click()
    expect(hero).to_have_attribute("data-mode", "building", timeout=15000)


def check_scene(page, out, label, expected, departments, reduced, report):
    def check(name, condition, detail=None):
        report["checks"].append({"name": name, "passed": bool(condition), "detail": detail})
        print("PASS" if condition else "FAIL", label, name, detail if not condition else "", flush=True)

    hero = page.locator(".full-office:visible")
    hero.first.wait_for(timeout=20000)
    canvas = page.locator(CANVAS + ":visible")
    canvas.first.wait_for(timeout=30000)
    check("exactly one full-office hero and one counted canvas", hero.count() == canvas.count() == 1)
    hero, canvas = hero.first, canvas.first
    hero.locator(".fo-badge").first.wait_for(timeout=20000)
    page.evaluate("document.fonts.ready")
    canvas.scroll_into_view_if_needed()
    page.wait_for_timeout(900)
    drawer = hero.locator('dialog.fo-drawer')
    if drawer.count():
        hero.get_by_role('button',name='Team roster',exact=True).click()
        drawer.wait_for(state='visible')
    state = scene_snapshot(hero)
    if drawer.count():
        hero.get_by_role('button',name='Close roster').click()
        drawer.wait_for(state='hidden')
        check("canvas fills the hero width", state["width"] >= state["viewport"]*.91, state["width"])
    report["scene"] = state
    check("WebGL context and drawing buffer", state["webgl"] and min(state["buffer"]) >= 100, state["buffer"])
    check("hero canvas fits the viewport", state["width"] >= min(240, state["viewport"] * .7)
          and state["height"] >= 150 and state["left"] >= -2 and state["right"] <= state["viewport"] + 2,
          [state["width"], state["height"], state["left"], state["right"]])
    check("no horizontal page overflow", state["overflow"] <= 2, state["overflow"])
    check("complete employee count", state["people"] == str(expected), state["people"])
    working = int(state["working"]) if re.fullmatch("[0-9]+", state["working"]) else -1
    check("valid active count", 0 <= working <= expected and (reduced or working > 0), working)
    rows = state["rows"]
    roster = {r["id"]: r for r in rows if r.get("id") and r.get("status")}
    rooms = {r.get("department") for r in rows}
    check("department signs and roster groups", rooms == set(state["signs"]) and len(state["signs"]) == len(rooms)
          and departments <= rooms and None not in rooms, state["signs"])
    check("complete unique employee roster", len(rows) == len(roster) == expected and all(r["visible"] for r in rows), len(roster))
    badges = state["badges"]
    statuses = {k: v["status"] for k, v in roster.items()}
    check("one projected badge per person with matching status", len(badges) == expected and
          {b["id"]: b.get("status") for b in badges} == statuses, len(badges))
    heads = state["heads"]
    check("distinct projected heads within the canvas", len(heads) == expected and
          len({(round(x, 1), round(y, 1)) for x, y in heads}) == expected and
          all(0 <= x <= state["width"] + 1 and 0 <= y <= state["height"] + 1 for x, y in heads), len(heads))
    check("one Connector", sum("connector" in k.lower() for k in roster) == 1)
    specialists = [r for r in rows if r.get("parent")]
    check("six or more specialists report to other roster members", len(specialists) >= 6 and
          all(r["parent"] in roster and r["parent"] != r["id"] for r in specialists), len(specialists))
    missing = SPECIALISTS - {r["id"] for r in specialists}
    check("all six specialist roles have a reporting line", not missing, sorted(missing))
    active = sum(v == "Active" for v in statuses.values())
    check("only Active people count as working", working == active, {"canvas": working, "roster": active})
    check("visible active, total and department counters", state["counters"] == [active, expected, len(rooms)], state["counters"])
    check("playback respects motion preference", state["reduced"] == str(reduced).lower() and
          state["playback"] == ("paused" if reduced else "running") and (not reduced or working == 0), state["playback"])
    page.screenshot(path=str(out / (label + ".png")))
    first = pixels(canvas)
    first.save(out / (label + "-pixels.png"))
    metrics = report["pixels"] = image_metrics(first)
    check("rendered scene has detail across the frame", metrics["detailed_tiles"] >= 8 and metrics["columns"] >= 4
          and metrics["rows"] >= 2 and metrics["colors"] >= 40, metrics)
    deltas = []
    for delay in (330, 520):
        page.wait_for_timeout(delay)
        current = pixels(canvas)
        delta = ImageChops.difference(first, current).convert("L")
        deltas.append(sum(delta.histogram()[6:]))
        first = current
    report["changed_pixels"] = deltas
    if reduced:
        check("reduced motion settles to a still image", deltas[-1] <= 3, deltas)
    else:
        check("animation changes the WebGL image", max(deltas) >= 4, deltas)
    choices = [r for r in specialists if r["visible"] and r["selected"] == "false"]
    check("keyboard-selectable employee", bool(choices))
    if choices:
        if drawer.count():
            hero.get_by_role('button',name='Team roster',exact=True).click()
        target = choices[-1]
        control = hero.locator(".fo-roster button[data-seat-id]").nth(target["index"])
        control.focus()
        check("employee receives keyboard focus", control.evaluate("e=>document.activeElement===e && e.tabIndex>=0"))
        page.keyboard.press("Enter")
        page.wait_for_timeout(300)
        after = scene_snapshot(hero)
        check("Enter selects the same person in roster and projection",
              all([r["id"] for r in after[key] if r.get("selected") == "true"] == [target["id"]]
                  for key in ("rows", "badges")), target["id"])
        check("inspector shows the specialist, parent and skills", bool(target.get("name"))
              and target["name"] in hero.locator(".fo-inspect h2").inner_text()
              and hero.locator(".fo-parent").is_visible() and hero.locator(".fo-skills span").count() > 0)
        check("selection preserves horizontal fit", after["overflow"] <= 2, after["overflow"])
        page.screenshot(path=str(out / (label + "-selection.png")))
    if drawer.count():
        if drawer.is_visible():
            hero.get_by_role('button', name='View desk', exact=True).click()
            drawer.wait_for(state='hidden')
            expect(hero).to_have_attribute('data-mode', 'desk', timeout=15000)
            check('view desk opens the selected desk', hero.get_attribute('data-mode') == 'desk')
            hero.locator('[data-camera="reset"]').click()
            expect(hero.locator('.fo-badge')).to_have_count(expected, timeout=15000)
            hero.get_by_role('button', name='Team roster', exact=True).click()
            page.keyboard.press('Escape')
            drawer.wait_for(state='hidden')
        def camera(name):
            hero.locator('[data-camera="'+name+'"]').click()
            page.wait_for_timeout(500 if reduced else 1300)
        if not reduced:
            hero.locator('.fo-badge').first.hover()
            check("hover reveals a named employee",hero.locator('[role=tooltip]').is_visible())
            page.mouse.move(3,3)
        camera('zoomIn')
        magnified = float(hero.get_attribute('data-zoom'))
        camera('zoomOut')
        check('zoom in and out',magnified > 1 and float(hero.get_attribute('data-zoom'))<magnified)
        camera('rotateRight')
        check('orbit changes the camera',abs(float(hero.get_attribute('data-rotation')))>1)
        camera('reset')
        check_building(page, hero, check, lambda name: page.screenshot(path=str(out / f"{label}-{name}.png")))
        check_access(page, hero, check)
        expect(hero.locator('.fo-badge')).to_have_count(expected, timeout=15000)
        check('exit restores full team',hero.get_attribute('data-walkthrough')=='false' and
              canvas.get_attribute('data-people')==str(expected) and hero.locator('.fo-badge').count()==expected)
    hero.get_by_role("button", name="Focus", exact=True).click()
    check("focus view opens", page.locator(".full-office.fo-expanded").is_visible())
    page.keyboard.press("Escape")
    page.wait_for_timeout(250)
    check("Escape exits focus view", not page.locator(".full-office.fo-expanded").count())
    check("single public office", not page.get_by_role("button", name="Working view", exact=True).count()
          and not page.locator(".floor-return,.team-floor").count())


def run(args):
    catalog = json.loads((ROOT / "web/src/catalog.json").read_text())["roles"]
    expected = args.expected or max(29, len(catalog))
    departments = DEPARTMENTS
    origin = FIXTURE if args.fixture else validate_origin(args.origin, allow_http=True)
    out = args.output or ROOT / "qa/artifacts" / datetime.now(timezone.utc).strftime("full-office-%Y%m%dT%H%M%S%fZ")
    out.mkdir(parents=True, exist_ok=True)
    result = {"origin": origin, "fixture": args.fixture, "expected": expected, "departments": sorted(departments), "cases": []}
    def save(final=False):
        result["finished"] = final
        result["passed"] = final and all(c["checks"] and not c["errors"] and
                                         all(v["passed"] for v in c["checks"]) for c in result["cases"])
        (out / "result.json").write_text(json.dumps(result, indent=2))

    with sync_playwright() as p:
        for engine in (["chrome", "webkit"] if args.browser == "both" else [args.browser]):
            try:
                browser = (p.webkit.launch() if engine == "webkit" else
                           p.chromium.launch(channel="chrome", args=["--enable-unsafe-swiftshader"]))
            except Exception as error:
                result["cases"].append({"browser": engine, "errors": [str(error)], "checks": []})
                continue
            for width, height, motion in VIEWPORTS:
                label = f"{engine}-{width}-{motion}"
                case = {"browser": engine, "width": width, "motion": motion, "errors": [], "checks": [], "skipped": []}
                result["cases"].append(case)
                errors = case["errors"]
                context = browser.new_context(viewport={"width": width, "height": height}, is_mobile=width < 600,
                                              has_touch=width < 600, reduced_motion=motion, service_workers="block")
                page = context.new_page()
                page.set_default_timeout(25000)

                def guard(route):
                    req = route.request
                    url = urlsplit(req.url)
                    if (req.method not in {"GET", "HEAD", "OPTIONS"} or not req.url.startswith(origin + "/")
                            or (url.path != "/api/site" and re.match(r"^/(api|admin|app|login|profile)(?:/|$)", url.path))):
                        errors.append("Blocked request " + req.method + " " + url.path)
                        route.abort()
                    elif args.fixture:
                        if url.path == "/office":
                            route.fulfill(content_type="text/html", body=fixture(args.fixture, expected))
                        else:
                            route.fulfill(status=204)
                    else:
                        route.continue_()

                # Local WebKit media-control blob URLs never go to the network.
                # Intercept network traffic only, including third-party subresources.
                context.route(re.compile(r"^https?://", re.I), guard)
                context.route_web_socket("**/*", lambda ws: (errors.append("Blocked WebSocket"), ws.close()))
                page.on("pageerror", lambda e: errors.append(str(e)[:400]))
                page.on("console", lambda m: errors.append(m.text[:400]) if m.type == "error" else None)
                page.on("requestfailed", lambda r: errors.append(f"{r.failure} {urlsplit(r.url).path}"))
                page.on("response", lambda r: errors.append(f"HTTP {r.status} {urlsplit(r.url).path}") if r.status >= 400 else None)
                try:
                    response = page.goto(origin + "/office", wait_until="domcontentloaded", timeout=30000)
                    if not response or response.status != 200 or page.url != origin + "/office":
                        raise RuntimeError("Expected public office HTTP 200 without redirect")
                    check_scene(page, out, label, expected, departments, motion == "reduce", case)
                except Exception as error:
                    errors.append(str(error)[:700])
                    try:
                        page.screenshot(path=str(out / (label + "-error.png")), timeout=5000)
                    except Exception:
                        pass
                finally:
                    save()
                    context.close()
                if errors:
                    print("ERROR", label, errors, flush=True)
            browser.close()
    save(final=True)
    print("PASS" if result["passed"] else "FAIL", out / "result.json")
    return 0 if result["passed"] else 1


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--origin", help="Explicit public HTTPS origin, or HTTP loopback for local development")
    source.add_argument("--fixture", choices=["good", "blank", "partial", "status", "frozen"])
    parser.add_argument("--browser", choices=["chrome", "webkit", "both"], default="chrome")
    parser.add_argument("--expected", type=int, help="Exact employee count, >=29. Default uses local catalog size, minimum 29.")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if args.expected is not None and args.expected < 29:
        parser.error("--expected must be at least 29")
    sys.exit(run(args))
