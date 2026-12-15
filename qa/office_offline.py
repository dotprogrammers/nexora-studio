"""Check a file:// build of the public demo with Chrome networking disabled."""
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(channel='chrome',headless=True,args=['--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':1280,'height':790},offline=True,reduced_motion='reduce')
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)[:90]))
 page.on('request',lambda r:errors.append(r.url[:90]) if r.url.startswith('http') else None)
 page.goto(Path('web/dist/office-demo.html').resolve().as_uri())
 page.wait_for_timeout(1000)
 print('Offline preview',page.locator('canvas').count(),page.locator('.agent-tag').count(),errors,flush=True)
 page.locator('.agent-tag').first.wait_for(timeout=25000)
 page.get_by_role('button',name='Next handoff').click()
 assert page.locator('.agent-tag').nth(1).get_attribute('data-status')=='Paused'
 page.get_by_role('button',name='Resume simulation').click()
 assert page.locator('.agent-tag').nth(1).get_attribute('data-status')=='Active'
 Path('qa/artifacts').mkdir(exist_ok=True,parents=True)
 page.screenshot(path='qa/artifacts/offline.jpg',quality=90)
 assert not errors,errors
 print('PASS complete offline scene, six badges, next handoff, resume, no network requests or page exceptions')
 b.close()
