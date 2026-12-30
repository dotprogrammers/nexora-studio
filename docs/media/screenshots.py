"""Refresh the product illustrations in the pilot archive, leaving historical counts dated."""
import base64
import re
from datetime import datetime, timezone

from playwright.sync_api import sync_playwright

from studio_capture import ROOT, PUBLIC, Studio


def update(path, illustrations, date):
    original = path.read_text()
    matches = re.findall(r'<figure>.*?</figure>', original, re.S)
    if len(matches) != len(illustrations):
        raise ValueError(f'Unexpected gallery in {path.name}')
    html = original
    for match, (picture, label) in zip(matches, illustrations):
        source = 'data:image/jpeg;base64,' + base64.b64encode(picture).decode()
        figure = f'<figure><img alt="{label}" src="{source}"><figcaption>{label}</figcaption></figure>'
        html = html.replace(match, figure, 1)
    if 'data-illustrated' not in html:
        raise ValueError('Identify historical counts and mark the current illustrations with data-illustrated')
    path.write_text(re.sub(r'(<time data-illustrated>)[^<]+', r'\g<1>'+date, html))
    print(path.name, len(matches), 'current views')


def pictures(browser):
    studio = Studio(browser,900)
    page = studio.page
    result = {}

    def shot(key):
        page.evaluate('document.fonts.ready')
        page.wait_for_timeout(650)
        result[key] = page.screenshot(type='jpeg',quality=92)

    try:
        studio.goto('/office','.fo-badge')
        page.wait_for_function("document.querySelectorAll('.fo-badge').length===29 && !!document.querySelector('.fo-stage canvas')")
        shot('office')
        page.locator('.fo-badge[data-employee="software-architect-agent"]').click()
        shot('specialist')
        studio.button('View desk').click()
        page.wait_for_timeout(400)
        studio.button('Zoom in').click()
        studio.button('Zoom in').click()
        page.wait_for_timeout(1000)
        shot('desk')
        # A clean view of the same room provides the fallback when WebGL is unavailable.
        studio.goto('/project-runs?case=sop','.office-stage canvas')
        page.wait_for_timeout(1550)
        page.locator('.office-stage canvas').first.screenshot(
            path=PUBLIC/'office.jpg', quality=92,
            style='body *{visibility:hidden!important;transition:none!important}.office-stage canvas{visibility:visible!important}')
        page.set_viewport_size({'width':390, 'height':844})
        studio.goto('/office','.fo-badge')
        page.wait_for_function("!!document.querySelector('.fo-stage canvas')")
        shot('phone')
        studio.goto('/architecture','.arch-board')
        field = page.locator('#team input[type=search]').first
        field.fill('engineer')
        page.locator('#team h2').first.evaluate("e=>scrollTo({top:e.getBoundingClientRect().top+scrollY-85,behavior:'instant'})")
        shot('directory')
        studio.demo()
        page.locator('.new-project').first.click()
        field = page.locator('input[name="name"]').first
        field.fill('Orchard log')
        page.locator('textarea[name="brief"]').first.fill('Save orchard visits offline and sync changes after reconnecting.')
        field.evaluate("e=>scrollTo({top:e.getBoundingClientRect().top+scrollY-150,behavior:'instant'})")
        shot('intake')
    finally:
        studio.close()
    return result


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome', args=['--use-angle=metal','--enable-unsafe-swiftshader'])
        try:
            views = pictures(browser)
        finally:
            browser.close()
    report = ROOT/'docs/03-production-report'
    date = datetime.now(timezone.utc).strftime('%d %B %Y')
    gallery = [(views['office'], 'The Nexora building has seven storeys. Its 29 desks belong to seven departments.'),
               (views['specialist'], 'Selecting a desk shows the specialist’s role, current task and skills.'),
               (views['desk'], 'The camera can zoom in after a desk is selected.'),
               (views['phone'], 'The same building in a 390-pixel viewport.')]
    update(report/'office.html', gallery, date)
    update(report/'responsive.html', [
        (views['phone'],'Virtual office'),
        (views['directory'],'Agent search and export'),
        (views['intake'],'Sample project form')], date)
    update(PUBLIC/'office-checks.html', gallery[:1], date)


if __name__=='__main__':
    main()
