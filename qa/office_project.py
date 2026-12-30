"""Playwright UI contract check using only synthetic private responses on a loopback server."""
from playwright.sync_api import sync_playwright
import json, sys
from pathlib import Path
from urllib.parse import urlsplit
from acceptance import validate_origin

origin=validate_origin(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:5217',allow_http=True)
if urlsplit(origin).hostname not in ['localhost','127.0.0.1','::1']:
    raise SystemExit('This fixture suite requires a loopback server.')
model={'id':'test','name':'Private fixture','stage':'scope_review','brief':'Synthetic assignment',
       'provider':'Cindy','model':'Test','tokens':None,'duration_ms':127,
       'meta':{'revision':2,'video':None,'tasks':[{'role':'frontend-agent','name':'Frontend','status':'planned',
        'detail':'Prepare the feature'}],
        'events':[{'actor':'Feedback Agent','message':'Change request recorded','created_at':'2026-12-15T06:00:00Z'},
                  {'actor':'Connector','message':'Assignments drafted','created_at':'2026-12-15T06:00:01Z'}]}}
errors=[]
def api(route):
    requested=urlsplit(route.request.url)
    if route.request.method!='GET':
        errors.append('Unexpected write '+requested.path)
        return route.abort()
    if requested.path=='/api/session':
        data={'user':{'admin':False,'name':'QA'},'settings':{'allow_ai':False}}
    elif requested.path=='/api/site':
        data={}
    elif requested.path=='/api/projects':
        data=[model]
    elif requested.path.endswith('/sessions'):
        data=[{'id':'sample','model':'Test'}]
    elif requested.path.endswith('/sessions/sample'):
        data={'id':'sample','model':'Test','messages':[]}
    else:
        errors.append('Unexpected API request '+requested.path)
        return route.abort()
    route.fulfill(status=200,content_type='application/json',body=json.dumps(data))

with sync_playwright() as w:
    b=w.chromium.launch(channel='chrome',headless=True,args=['--enable-unsafe-swiftshader'])
    page=b.new_page(viewport={'width':1280,'height':900},reduced_motion='reduce')
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.route('**/api/**',api)
    page.goto(origin+'/app')
    page.locator('.agent-tag').first.wait_for(timeout=45000)
    assert page.locator('.agent-tag').count()==6
    assert page.locator('.agent-tag[data-status="Active"]').count()==0
    assert page.locator('.handoff[data-from="Feedback"][data-to="Strategy"]').count()==1
    assert page.locator('.handoff').get_attribute('data-freeze')=='true'
    assert page.locator('.agent-tag').first.get_attribute('data-status')=='Paused'
    assert page.locator('.agent-tag').nth(2).get_attribute('data-status')=='Pending'
    assert page.locator('.floor-buttons,select[aria-label="Sample project"]').count()==0
    assert page.get_by_label('Active project').input_value()=='test'
    assert 'Simulation' not in page.locator('.team-floor').inner_text()
    print('PASS private fixture has recorded feedback, paused review, pending roles and no simulation controls',flush=True)
    model['stage']='awaiting_harness'
    model['meta']['review_status']='queued'
    page.wait_for_selector('.agent-tag[data-station="Strategy"][data-status="Pending"]',timeout=16000)
    assert page.locator('.handoff,.agent-tag[data-status="Active"]').count()==0
    model['meta']['review_status']='blocked'
    page.wait_for_selector('.agent-tag[data-station="Strategy"][data-status="Stopped"]',timeout=16000)
    assert page.locator('.agent-tag[data-status="Inactive"]').count()==5
    print('PASS real polling loop responds to queued and blocked fixture data without replaying handoffs',flush=True)
    def verify_people(expected):
        page.wait_for_function('''n=>document.querySelector('.team-floor')?.dataset.working===String(n)
           &&document.querySelector('canvas')?.dataset.people===String(n)
           &&document.querySelectorAll('.crew button').length===n
           &&document.querySelectorAll('.agent-tag[data-occupied=true]').length===n''',arg=expected,timeout=25000)
        assert page.locator('canvas').count()==1
        print('PASS',expected,'distinct people in the private office',flush=True)
    def save(name):
        Path('qa/artifacts').mkdir(exist_ok=True,parents=True)
        page.screenshot(path='qa/artifacts/'+name+'.jpg',quality=92)
    verify_people(0)
    save('office-empty')
    model['meta']['review_status']='queued'
    model['meta']['video']='queued'
    model['active_workers']=[dict(name='Presentation & Creative',role='presentation-creative-agent',job='briefing',detail='Rendering the narrated briefing')]
    page.emulate_media(reduced_motion='no-preference')
    verify_people(1)
    assert page.locator('.agent-tag[data-occupied=true]').first.inner_text().startswith('Presentation')
    assert page.locator('.office-stage').bounding_box()['y']<210
    save('office-briefing')
    page.get_by_role('button',name='Pause motion').click()
    verify_people(1)
    page.get_by_role('button',name='Resume motion').click()
    model['active_workers']=[]
    model['stage']='working'
    model['meta']['tasks']=[dict(name=n,role=n.lower()+'-agent',detail='Implementing the approved task',status='running') for n in ['Frontend','Backend','SQA']]
    verify_people(3)
    save('office-three')
    people=json.loads(Path('web/src/catalog.json').read_text())['roles']
    model['meta']['tasks']=[dict(name=a['name'],role=a['id'],detail='Working',status='active') for a in people]
    verify_people(len(people))
    save('office-all')
    model['meta']['tasks']=[]
    model['stage']='held'
    verify_people(0)
    page.set_viewport_size({'width':320,'height':740})
    page.wait_for_timeout(300)
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors
    print('PASS private layout at 320px with no writes or page exceptions')
    b.close()
