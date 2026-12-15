"""Check both portable office downloads in offline Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome', headless=True, args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 1280, 'height': 790}, offline=True, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda _: errors.append('exception'))
    page.on('request', lambda r: errors.append('external request') if r.url.startswith('http') else None)
    try:
        for name in ('office-demo.html', 'full-office.html'):
            page.goto(Path('web/dist', name).resolve().as_uri())
            expect(page.locator('.fo-badge')).to_have_count(29, timeout=40000)
            expect(page.locator('.fo-sign')).to_have_count(7)
            page.get_by_role('button', name='Next step', exact=True).click()
            page.locator('.fo-play').click()
            expect(page.locator('.fo-badge[data-status="Active"]').first).to_be_visible()
            page.locator('[data-camera=walkStart]').click()
            expect(page.locator('.fo-stops')).to_be_visible()
            page.locator('[data-camera=walkStop]').click()
            expect(page.locator('.fo-badge')).to_have_count(29)
            page.get_by_role('button', name='Team roster', exact=True).click()
            page.get_by_label('Search roster').fill('Connector')
            expect(page.locator('[data-seat-id="connector-agent"]')).to_be_visible()
            page.keyboard.press('Escape')
            assert not errors, errors
            print('PASS', name, '29 seats, 7 departments, simulation, walkthrough, roster, no network', flush=True)
    finally:
        browser.close()
