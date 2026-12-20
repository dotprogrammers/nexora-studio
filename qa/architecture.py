"""Read-only browser coverage for Studio's three-lane architecture and audit."""
from pathlib import Path
import argparse, json, hashlib
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument("--origin",default="http://127.0.0.1:5236")
parser.add_argument("--browser",choices=["chrome","webkit","firefox"],default="chrome")
parser.add_argument("--axe",type=Path)
opt=parser.parse_args()
base=opt.origin.rstrip("/")
root=Path(__file__).resolve().parents[1]
dist=root/"web/dist"
out=root/"qa/artifacts/architecture"/opt.browser
out.mkdir(parents=True,exist_ok=True)
errors=[]
report=json.loads((root/"web/public/progress.json").read_text())
roles=json.loads((root/"web/src/catalog.json").read_text())["roles"]
assert all((s=="verified") == (not gap) for name,s,note,gap in report["items"])
with sync_playwright() as w:
    browser=(w.chromium.launch(channel="chrome",args=["--enable-unsafe-swiftshader"]) if opt.browser=="chrome"
             else getattr(w,opt.browser).launch())
    page=browser.new_page(viewport={"width":1440,"height":1030},service_workers="block")
    page.set_default_timeout(30000)
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("response",lambda r:errors.append((r.url,r.status)) if r.status>=400 else None)
    page.on("request",lambda r:errors.append(r.method) if r.method not in ["GET","HEAD","OPTIONS"] else None)
    def load(path,selector):
        page.goto(base+path,wait_until="domcontentloaded")
        page.locator(selector).first.wait_for()
    def sizes(name):
        for width in [1440,1024,768,390,320]:
            page.set_viewport_size({"width":width,"height":1030})
            page.wait_for_timeout(80)
            delta=page.evaluate("document.documentElement.scrollWidth-innerWidth")
            assert delta<=1,(name,width,delta)
            if width in (1440,390):
                page.screenshot(path=str(out/(name+'-'+str(width)+'.jpg')),quality=88)
        page.set_viewport_size({"width":1440,"height":1030})
    def audit():
        if not opt.axe:return
        page.add_script_tag(path=str(opt.axe))
        violations=page.evaluate("""async()=> (await axe.run({runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa']})).violations.map(x=>[x.id,x.nodes[0].target,x.nodes[0].failureSummary.slice(0,110)])""")
        assert not violations,violations
    load('/architecture','.arch-gate')
    board=page.locator('#architecture')
    expect(board).to_have_attribute('data-tracing','true')
    expect(board).to_have_attribute('data-step','1',timeout=14500)
    page.locator('.arch-play').click()
    expect(board).to_have_attribute('data-tracing','false')
    page.get_by_role("button",name="Previous gate",exact=True).focus()
    page.keyboard.press("Enter")
    expect(board).to_have_attribute('data-step','0')
    sizes("map")
    covered=set()
    for i in range(5):
        page.locator('.arch-gate').nth(i).click()
        expect(board).to_have_attribute('data-step',str(i))
        page.locator('.arch-roster').click()
        covered.update(page.locator('.arch-roles summary').all_text_contents())
        page.locator('.arch-roles summary').first.click()
        assert page.locator('.arch-roles details[open] a').count()>=2
    assert {x.strip() for x in covered}=={r['name'].removesuffix(' Agent') for r in roles},covered
    page.locator('#aidlc summary').click()
    expect(page.locator('.arch-phases p')).to_have_count(33)
    for scope in ['bugfix','security-patch','enterprise','all']:
        page.locator('#aidlc select').select_option(scope)
        assert page.locator('.arch-phases p').count() in range(1,34)
    page.locator('#connectors summary').click()
    for i in range(6):
        page.locator('.arch-choices button').nth(i).click()
        expect(page.locator('.arch-trio p')).to_have_count(3)
    assert "draft" in page.locator('.arch-trio').inner_text().lower()
    sizes("expanded")
    audit()
    print("PASS map, autoplay and keyboard, all catalog roles, AI-DLC and plugin examples",flush=True)
    page.emulate_media(reduced_motion="reduce")
    load('/requirements-review.html','#rows article')
    sizes("report")
    assert page.locator('#rows article').count()==len(report['items'])
    page.locator('[data-filter="blocked"]').click()
    expect(page.locator('#rows article:visible')).to_have_count(1)
    page.locator('#milestone-filter').select_option('open')
    expect(page.locator('#rows article:visible')).to_have_count(sum(r[1]!='verified' for r in report['items']))
    page.locator('#search').fill('Figma')
    expect(page.locator('#rows article:visible')).to_have_count(1)
    page.locator('.clear').click()
    audit()
    load('/planning-atlas.html','#map .card')
    assert page.locator('#map .card').count()==15
    page.locator('#play').click()
    expect(page.locator('#tour')).to_be_visible()
    sizes("atlas")
    print("PASS report filters and original trace",flush=True)
    for asset in ['studio-flow.html','requirements-review.html']:
        response=page.request.get(base+'/'+asset)
        assert response.ok and hashlib.sha256(response.body()).digest()==hashlib.sha256((dist/asset).read_bytes()).digest()
    load('/#architecture','#landing-title')
    assert not page.locator('#architecture,#team,.full-office,.arch-gate').count()
    load('/office#architecture','.arch-gate')
    expect(board).to_have_attribute('data-tracing','false')
    assert page.locator('.arch-gate').count()==5
    page.locator('.fo-badge,.fo-plan [data-employee]').first.wait_for()
    page.locator('.arch-gate').nth(2).click()
    expect(page.locator('.arch-detail h3')).to_contain_text('Build')
    print("PASS homepage, motion preference and download checksums",flush=True)
    # WebKit offline emulation blocks even file: navigation. Deny network
    # requests at the browser boundary and keep local document loading enabled.
    def deny_external(route):
        errors.append("Unexpected network request from offline report")
        route.abort()
    page.context.route("http://**/*",deny_external)
    page.context.route("https://**/*",deny_external)
    if opt.browser!="webkit":page.context.set_offline(True)
    for file,selector in [('studio-flow.html','.arch-gate'),('requirements-review.html','#rows article')]:
        page.goto((dist/file).as_uri(),wait_until='domcontentloaded')
        page.locator(selector).first.wait_for()
        sizes('offline-'+file)
        if 'flow' in file:
            page.locator('.arch-gate').last.click()
            expect(page.locator('.arch-detail h3')).to_contain_text('Hand over')
    browser.close()
    assert not errors,errors[:4]
    print("PASS offline, five viewports and browser errors",opt.browser)
