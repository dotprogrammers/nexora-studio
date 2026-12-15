"""Read-only browser acceptance for the public office. No private accounts required."""
import argparse
import json
import pathlib
from playwright.sync_api import sync_playwright
from acceptance import validate_origin

def run(origin, out):
    out.mkdir(parents=True, exist_ok=True)
    checks = []
    errors = []
    def check(ok, label):
        if not ok:
            raise AssertionError(label)
        print('PASS', label, flush=True)
        checks.append(label)

    with sync_playwright() as w:
        browser = w.chromium.launch(channel='chrome', headless=True,
                                    args=['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
        page = browser.new_page(viewport={'width':1440, 'height':900}, reduced_motion='reduce',
                                service_workers='block')
        page.set_default_timeout(45000)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('request', lambda r: errors.append('Unexpected request '+r.method)
                if r.method not in ['GET','HEAD','OPTIONS'] else None)
        page.on('console',lambda m: errors.append(m.text[:200]) if m.type=='error' else None)
        page.goto(origin+'/office', wait_until='domcontentloaded')
        tags = page.locator('.agent-tag')
        canvas = page.locator('.office-stage canvas')
        def press(name):
            page.get_by_role('button', name=name, exact=True).click()
        def statuses():
            return tags.evaluate_all('all=>all.map(e=>e.dataset.status)')
        def frame(name):
            page.screenshot(path=str(out/(name+'.jpg')), quality=92)
        tags.first.wait_for()
        check(canvas.count()==1 and tags.count()==6, 'WebGL canvas and six projected station tags')
        check(statuses()==['Paused','Pending','Pending','Pending','Idle','Inactive'],'Reduced motion starts paused')
        check(page.locator('svg.handoff marker').count()==1,'Directional marker remains visible without animation')
        page.evaluate('document.fonts.ready')
        page.locator('.office-stage canvas').screenshot(path=str(out/'empty-labels.jpg'),quality=94,
            style='.agent-tag,.look-closer,.runner-tag,.handoff{visibility:hidden!important}')
        canvas.focus()
        page.keyboard.press('End')
        page.keyboard.press('Enter')
        check(tags.nth(5).get_attribute('aria-pressed')=='true', 'Keyboard selects the last workstation')
        tags.nth(2).click()
        check('Software engineer' in page.locator('.agent-card').inner_text(),'Badge selection and agent inspector agree')
        press('Desk view · Zoom to selected desk')
        page.wait_for_function("document.querySelectorAll('.agent-tag').length===1")
        check(tags.first.get_attribute('data-station')=='Engineering', 'Close-up isolates the selected desk')
        press('Resume simulation')
        frame('detail')
        press('Pause simulation')
        press('Whole floor · Show whole floor')
        press('Expand office')
        page.keyboard.press('Escape')
        check(page.locator('.floor-focus').count()==0,'Escape returns to the regular view')
        for n in range(3):
            press('Next handoff')
        check(page.locator('.handoff').get_attribute('data-from')=='Quality' and
              page.locator('.handoff').get_attribute('data-to')=='Engineering','Correction reverses the handoff')
        press('Resume simulation')
        frame('revision')
        press('Pause simulation')
        for n in range(5):
            press('Next handoff')
        check(statuses()==['Completed']*6 and page.locator('.handoff').count()==0,'All six complete after final receipt')
        press('Replay simulation')
        press('Stop simulation')
        check('Stopped' in statuses() and page.locator('.handoff').count()==0, 'Stop clears transfers')
        press('Restart simulation')
        press('Pause simulation')
        check('Paused' in statuses(),'Pause holds the current task')
        for width,height in [(320,740),(390,844),(768,1024),(1024,768),(1280,720),(1440,900)]:
            page.set_viewport_size({'width':width,'height':height})
            page.wait_for_timeout(350)
            ok=page.evaluate("""() => {
              const stage=document.querySelector('.office-stage').getBoundingClientRect()
              const boxes=[...document.querySelectorAll('.agent-tag')].map(e=>e.getBoundingClientRect())
              return document.documentElement.scrollWidth <= innerWidth+1 && boxes.length===6 &&
              boxes.every((a,i)=>a.left>=stage.left&&a.right<=stage.right&&a.top>=stage.top&&a.bottom<=stage.bottom&&
                boxes.every((b,j)=>i===j||a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top))
            }""")
            check(ok, str(width)+'px · no overflow, clipped tags or collisions')
            if width in [320,390,1280]:
                frame('width-'+str(width))
        page.emulate_media(reduced_motion='no-preference')
        page.get_by_label('Sample project').select_option('1')
        check('Active' in statuses() and 'offline inspection' in page.locator('.floor-now').inner_text(),
              'Switching sample projects starts the correct job')
        runner=page.locator('.runner-tag')
        runner.wait_for(state='visible')
        packet=page.locator('.handoff g')
        start=packet.get_attribute('transform')
        page.wait_for_function("start=>document.querySelector('.handoff g')?.getAttribute('transform')!==start",arg=start)
        check(True,'The work item moves along its route')
        page.wait_for_function("()=>parseFloat(document.querySelector('.runner-tag').style.left)>30")
        frame('desktop')
        press('Pause simulation')
        frozen=runner.get_attribute('style')
        page.wait_for_timeout(400)
        check(frozen==runner.get_attribute('style'),'Walking Connector stays still on pause')
        check(not errors,'No page exceptions, console errors or writes')
        def people(n):
            page.wait_for_function('''n=>document.querySelector('canvas').dataset.people===String(n)
                &&document.querySelector('.team-floor').dataset.working===String(n)
                &&document.querySelectorAll('.crew button').length===n''',arg=n,timeout=12000)
        press('Stop simulation')
        people(0)
        check(True, 'Stopped demo leaves all desks empty')
        press('Restart simulation')
        people(5)
        check(canvas.get_attribute('data-courier')=='true' and page.locator('.agent-tag[data-occupied=true]').count()==4,
              'Four seated agents and one Connector match the five-person counter')
        press('Next handoff')
        people(3)
        check(not errors,'Design handoff updates to exactly three people without errors')
        browser.close()
    (out/'result.json').write_text(json.dumps({'origin':origin,'checks':checks,'errors':errors},indent=2))

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--origin',default='https://studio.rultest5.com')
    parser.add_argument('--output',default='qa/artifacts/office')
    args=parser.parse_args()
    run(validate_origin(args.origin,allow_http=True), pathlib.Path(args.output))
