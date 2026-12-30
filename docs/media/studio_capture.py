"""Offline product shots from the built web app. No access to a real session or API."""
import hashlib
import json
import mimetypes
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / 'web/public'
DIST = ROOT / 'web/dist'
ORIGIN = 'http://127.0.0.1:5217'
RUNS = {r['key']: r for r in json.loads((ROOT/'web/src/projectRuns.json').read_text())}
BRAND = 'Nexora Studio'


def fixture(stage='scope_review', key=None):
    """An isolated, fictional session to show features outside the public demo."""
    spec = json.loads((PUBLIC/'examples/fieldwork-blueprint.json').read_text())
    fingerprint = hashlib.sha256(json.dumps(spec, sort_keys=True).encode()).hexdigest()
    blueprint = dict(spec=spec, digest=fingerprint, warnings=[], checks=[
        dict(id=f'C{i}', title=title, detail=detail, service=service)
        for i, (service, title, detail) in enumerate([
            ('identity', 'Identity and permissions', 'Verify that only assigned field staff can edit a report.'),
            ('observations', 'Offline changes', 'Reconnect and verify that a field note is saved exactly once.'),
            ('media', 'Photo attachments', 'Confirm that interrupted uploads resume without losing the original.'),
            ('synchronization', 'Conflict review', 'Queue conflicting observations for a manual decision.'),
        ], 1)])
    run = RUNS[key or 'prd']
    tasks = [dict(t, detail='Review the '+t['name'].lower()+' requirements for this revision.') for t in run['tasks']]
    meta = dict(revision=run['revision'] if key else 2, tasks=tasks, events=run['events'],
                video='ready' if stage == 'handoff_review' else None, starter=None,
                source=run['file'] if key else None, requires_review=False, blueprint=None if key else blueprint)
    return dict(id='field-demo', stage=stage, meta=meta, active_workers=[], vault_labels=[],
                name=run['name'] if key else 'Field notes',
                brief=run['summary'] if key else 'Collect site observations and photos offline. Reconcile updated reports when field teams reconnect.',
                provider='Cindy', model='Studio demo', duration_ms=run['durationMs'] if key else 8420,
                tokens=None, updated_at='2026-12-15T07:30:00Z')


class Studio:
    def __init__(self, browser, height=810, artwork=None, stepped=False):
        self.artwork = artwork
        self.context = browser.new_context(viewport={'width':1440,'height':height}, device_scale_factor=1,
                                          locale='en-US', timezone_id='UTC', service_workers='block')
        self.project = None
        self.errors = []
        self.context.route('**/*', self.route)
        self.page = self.context.new_page()
        self.page.set_default_timeout(10000)
        self.page.on('pageerror', lambda error: self.errors.append(str(error)))
        # A stepped page can stop its clock and move on one film frame at a time.
        self.held = False
        if stepped:
            self.page.clock.install()

    def route(self, route):
        req = route.request
        u = urlsplit(req.url)
        if u.netloc != urlsplit(ORIGIN).netloc or req.method != 'GET':
            self.errors.append(f'Blocked {req.method} {u.path}')
            return route.abort()
        path = u.path
        if path == '/api/site':
            return route.fulfill(json={})
        if path == '/api/session':
            user = dict(name='Morgan Lee',title='Project lead',email='morgan@example.invalid',admin=False,
                        provider='Cindy',model='Studio demo') if self.project is not None else None
            return route.fulfill(json=dict(user=user, settings=dict(intake=True,max_mb=16,
                    providers={'Cindy':['Studio demo','Studio preview']},allow_ai=False),csrf='fixture'))
        if path == '/api/projects':
            return route.fulfill(json=[self.project] if self.project else [])
        if path.endswith('/sessions'):
            return route.fulfill(json=[dict(id='sample',model='Studio demo')])
        if path.endswith('/sessions/sample'):
            return route.fulfill(json=dict(id='sample',model='Studio demo',messages=[]))
        if path == '/api/openapi.json':
            return route.fulfill(path=ROOT/'api/openapi.json', content_type='application/json')
        if path.startswith('/api/'):
            self.errors.append('Unmapped fixture '+path)
            return route.abort()
        if self.artwork and path in {f'/runs/{key}.jpg' for key in RUNS} | {'/tour-cover.jpg'}:
            key = 'office' if path == '/tour-cover.jpg' else Path(path).stem
            cover = self.artwork / (key+'-cover.jpg')
            if cover.is_file():
                return route.fulfill(path=cover,content_type='image/jpeg')
        file = (DIST / path.lstrip('/')).resolve()
        if not file.is_relative_to(DIST):
            return route.abort()
        if not file.is_file():
            if file.suffix:
                self.errors.append('Missing local asset '+path)
                return route.fulfill(status=404,body='Missing local asset')
            file = DIST/'index.html'
        route.fulfill(path=file,content_type=mimetypes.guess_type(file.name)[0] or 'application/octet-stream')

    def goto(self,path,selector):
        self.page.goto(ORIGIN+path,wait_until='domcontentloaded')
        self.page.locator(selector).first.wait_for(state='visible')
        self.page.evaluate('document.fonts.ready')
        self.page.wait_for_timeout(250)
        if self.errors:
            raise RuntimeError(self.errors)

    def demo(self,role='user'):
        self.goto('/demo/login','.demo-access')
        self.button('Demo '+role).click()
        self.page.locator('#members' if role=='admin' else '#project-details').wait_for(state='attached')
        self.page.evaluate('document.fonts.ready')

    def hold(self):
        """Stop the page's clock. From here, only rest() and step() move timers, animations and the 3D scene."""
        self.page.clock.pause_at(self.page.evaluate('Date.now()')/1000+.1)
        self.held = True

    def step(self,ms):
        """Advance the page by an exact time, however long the drawing takes. CSS animations have a clock of their own."""
        self.page.clock.run_for(ms)
        self.page.evaluate("""ms=>{
          const times=window.filmTimes??=new WeakMap()
          for(const item of document.getAnimations()){
            if(!times.has(item)){ if(item.playState!=='running')continue; times.set(item,0); item.pause() }
            const time=times.get(item)+ms
            times.set(item,time)
            if(time<item.effect.getComputedTiming().endTime)item.currentTime=time
            else item.finish()
          }
        }""",ms)

    def rest(self,ms):
        if self.held:
            for _ in range(max(1,round(ms/100))):
                self.step(100)
        else:
            self.page.wait_for_timeout(ms)

    def button(self,name):
        return self.page.get_by_role('button',name=name,exact=True).first

    def close(self):
        self.context.close()
        if self.errors:
            raise RuntimeError(self.errors)
