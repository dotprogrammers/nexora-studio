"""Exercise sample credentials, project decisions, admin filters and CSV downloads.
All private API requests are intercepted. No real sessions or accounts are used.
"""
from pathlib import Path
import argparse
import csv
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
from acceptance import validate_origin

def verify(browser, origin):
    host = urlsplit(origin)
    ctx = browser.new_context(service_workers='block', reduced_motion='reduce',
                              viewport={'width': 1280, 'height': 810}, accept_downloads=True)
    ctx.add_cookies([dict(name='studio_test_sentinel', value='unchanged', url=origin)])
    failures = []
    def guard(route):
        req = route.request
        url = urlsplit(req.url)
        # WebKit exposes local artwork as blob image requests. These never leave this origin.
        if req.method == 'GET' and req.resource_type == 'image' and req.url.startswith('blob:' + origin + '/'):
            return route.continue_()
        if req.method != 'GET' or url.netloc != host.netloc:
            failures.append('unexpected remote or write operation')
            return route.abort()
        if url.path.startswith('/api/'):
            if not urlsplit(page.url).path.startswith('/demo/') and url.path in ('/api/site','/api/session'):
                return route.fulfill(json={'user': None, 'settings': None, 'csrf':'test'} if url.path=='/api/session' else {})
            failures.append('unexpected API request')
            return route.abort()
        route.continue_()
    ctx.route('**/*', guard)
    page = ctx.new_page()
    page.set_default_timeout(40000)
    page.on('pageerror', lambda _: failures.append('page error'))
    def button(text):
        return page.get_by_role('button', name=text, exact=True)
    def visit(path):
        page.goto(origin + path, wait_until='domcontentloaded')
    try:
        visit('/')
        page.get_by_role('link',name='Try the demo',exact=True).first.click()
        page.wait_for_url('**/demo/login')
        button('Demo user').wait_for()
        visit('/login')
        button('Demo user').click()
        page.wait_for_url('**/demo/app')
        button('New project').first.click()
        page.locator('input[name="name"]').fill('Glacier field journal')
        page.locator('textarea[name="brief"]').fill('Plan a shared offline journal for field crews with an exportable activity log.')
        button('Create workspace').click()
        expect(page.locator('#project-details > .panel > h2').filter(has_text='Glacier field journal')).to_have_text('Glacier field journal', timeout=30000)
        for label in ('Hold', 'Resume review', 'Approve scope'):
            button(label).click()
        page.get_by_text('Scope approved in this tab.',exact=False).wait_for()
        page.locator('textarea[name="text"]').fill('Add a French-language offline index.')
        button('Send feedback').click()
        button('Approve scope').wait_for()
        expect(page.locator('#project-details .pre').first).to_contain_text('French-language')
        # The prompt can preview a file locally. Deny all network writes and demo API traffic.
        expect(page.locator('input[type=file]')).to_have_count(1)
        picker = page.locator('#project-details .pc-attach input[type=file]')
        picker.set_input_files({'name':'sample.txt','mimeType':'text/plain','buffer':b'Fictional notes'})
        button('Remove sample.txt').click()
        expect(button('Remove sample.txt')).to_have_count(0)
        assert not page.locator('input[type=password],a[href^="/api/"],input[name="source"]').count()
        button('Exit demo').click()
        page.wait_for_url('**/demo/login')
        for route, role, password in [('/admin','user','StudioUserDemo!'), ('/demo/login','admin','StudioAdminDemo!')]:
            visit(route)
            page.locator('input[name=email]').fill(role+'@studio.example.invalid')
            page.locator('input[name=password]').fill(password)
            button('Open demo' if route.startswith('/demo') else 'Sign in').click()
            page.wait_for_url('**/demo/'+('admin' if role=='admin' else 'app'))
            if role=='user':
                button('Exit demo').click()
                page.wait_for_url('**/demo/login')
        page.locator('#members').wait_for()
        button('Connectors').click()
        page.get_by_label('Connectors per page',exact=True).select_option(label='All')
        expect(page.locator('.cc-list button')).to_have_count(10)
        button('Audit log').click()
        button('Next audit page').click()
        assert not page.locator('input[type=file],input[type=password],a[href^="/api/"]').count()
        group = page.get_by_role('region', name='Project activity', exact=True)
        stage = group.locator('.tools select').first
        stage.select_option(index=1)
        with page.expect_download() as event:
            button('Export filtered Project activity as CSV').click()
        with Path(event.value.path()).open(encoding='utf-8-sig',newline='') as stream:
            rows = list(csv.reader(stream))
        assert 1 < len(rows) < 49 and set(row[2] for row in rows[1:]) == {stage.input_value()}
        button('Exit demo').click()
        page.wait_for_url('**/demo/login')
        assert not failures, failures
        assert [(c['name'], c['value']) for c in ctx.cookies()] == [('studio_test_sentinel','unchanged')]
        print('PASS manual and quick sign-in, project feedback, connector and audit paging, filtered CSV, private isolation',flush=True)
    finally:
        ctx.close()

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--origin', required=True)
    parser.add_argument('--browser', choices=['chrome','webkit','both'], default='both')
    args = parser.parse_args()
    target = validate_origin(args.origin, allow_http=True)
    with sync_playwright() as pw:
        for name in ['chrome','webkit'] if args.browser=='both' else [args.browser]:
            b = pw.webkit.launch() if name=='webkit' else pw.chromium.launch(channel='chrome',args=['--enable-unsafe-swiftshader'])
            try:
                print(name,flush=True)
                verify(b, target)
            finally:
                b.close()
