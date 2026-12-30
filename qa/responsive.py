"""Responsive and interaction checks. Private fixtures are restricted to loopback."""
import argparse, json, csv, io, datetime, re, threading
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit,parse_qs
from playwright.sync_api import sync_playwright
from acceptance import validate_origin

args=argparse.ArgumentParser()
args.add_argument('--origin',help='Public HTTPS site. Omit for a local build and isolated private fixtures.')
args.add_argument('--browser',choices=['chrome','webkit','firefox'],required=True)
args.add_argument('--out',type=Path,default=Path('qa/artifacts/responsive'))
args.add_argument('--axe',type=Path)
opt=args.parse_args()
local=not opt.origin
class Preview(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory='web/dist',**kwargs)
    def log_message(self,*args):pass
    def do_GET(self):
        path=urlsplit(self.path).path
        if path=='/api/openapi.json':
            self.send_response(200)
            self.send_header('Content-Type','application/json')
            self.end_headers()
            self.wfile.write(Path('api/openapi.json').read_bytes())
            return
        if path in ['/login','/profile','/app','/admin','/office']:self.path='/index.html'
        if path=='/progress':self.path='/progress.html'
        super().do_GET()
    def do_POST(self):
        # Check multipart bytes at the receiving server. Some browser protocols omit file bytes.
        if self.path!='/api/projects':return self.send_error(404)
        length=int(self.headers.get('Content-Length',0))
        if length<1 or length>2**21:return self.send_error(400)
        writes.append(self.rfile.read(length))
        self.send_response(201)
        self.send_header('Content-Type','application/json')
        self.end_headers()
        self.wfile.write(b'{"id":"item-1"}')

if local:
    server=ThreadingHTTPServer(('127.0.0.1',0),Preview)
    origin='http://127.0.0.1:'+str(server.server_port)
    threading.Thread(target=server.serve_forever,daemon=True).start()
else:origin=validate_origin(opt.origin)
out=opt.out/opt.browser
out.mkdir(exist_ok=True,parents=True)
checks=[];errors=[];audits={};writes=[];screens=[]
def check(ok,label):
    if not ok: raise AssertionError(label)
    checks.append(label)
    print('PASS',label,flush=True)
def shot(name):
    page.screenshot(path=out/(name+'.jpg'),quality=86)
    screens.append(name)
def receipt():
    (out/'result.json').write_text(json.dumps(dict(origin=origin,browser=opt.browser,version=browser.version,
        date=datetime.datetime.now(datetime.timezone.utc).isoformat(),checks=checks,errors=errors,screens=screens,
        fixtures=local,audits=audits),indent=2))
def region(label): return page.locator('.records[aria-label="'+label+'"]')
def btn(name): return page.get_by_role('button',name=name,exact=True)
def open_route(path,selector):
    page.goto(origin+path,wait_until='domcontentloaded')
    page.locator(selector).first.wait_for()
    page.locator('#studio-ambient').wait_for(state='attached')
    page.evaluate('document.fonts.ready')
    page.wait_for_timeout(180)
def screen_set(name):
    for width,height in [(320,700),(390,844),(768,1024),(844,390),(1024,768),(1440,900)]:
        page.set_viewport_size(dict(width=width,height=height))
        # The side menu of the private pages slides away in .22 s, and its buttons fade after it.
        page.wait_for_timeout(600 if page.locator('.dash-side').count() else 135)
        if name=='office':
            # Responsive repacking and head projection follow the WebGL resize.
            # Require the new aspect ratio and all markers before testing the layout.
            page.wait_for_function("""()=>{
                const canvas=document.querySelector('.fo-stage canvas')
                const tags=[...document.querySelectorAll('.fo-badge')]
                if(!canvas||tags.length!==29)return false
                const region=canvas.getBoundingClientRect()
                return Math.abs(region.width/region.height-canvas.width/canvas.height)<.025
                    && tags.every(tag=>{const b=tag.getBoundingClientRect();return b.left>=-1&&b.right<=innerWidth+1})
            }""",timeout=8000)
        bad=page.evaluate("""()=>{
          const list=[...document.querySelectorAll('a,button,textarea,select,input,summary,video,.tools,.pager,article')].filter(n=>{
            const r=n.getBoundingClientRect()
            // The closed side menu waits outside the screen. It is hidden, so nobody can reach it by accident.
            if(!r.width||!r.height||getComputedStyle(n).visibility==='hidden'||n.closest('.opblock-body,.table-container,pre'))return false
            return r.left< -1||r.right>innerWidth+1
          }).map(n=>[n.tagName,n.className,(n.getAttribute('aria-label')||n.textContent).slice(0,25)])
          if(document.documentElement.scrollWidth>innerWidth+1) list.unshift(document.documentElement.scrollWidth)
          return list.slice(0,4)
        }""")
        if bad:
            shot(name+'-error-'+str(width))
            raise AssertionError((name,width,bad))
        if width==390 and name in ['office','profile','admin','new','login','architecture','projects','api','progress']:shot(name+'-390')
        if width==1440 and name in ['office','login','admin','projects']:shot(name+'-1440')
    check(True,name+' · six layouts, 320–1440 px including landscape')
    if opt.axe:
        page.add_script_tag(path=str(opt.axe))
        audits[name]=page.evaluate("""async()=> (await axe.run({runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa']})).violations.map(v=>[v.id,v.nodes.length,v.nodes.slice(0,2).map(n=>[n.target,n.failureSummary.slice(0,175)])])""")
        if audits[name]:print('ACCESSIBILITY',name,audits[name],flush=True)
    receipt()

def export(button):
    with page.expect_download() as event: button.click()
    download=event.value
    assert not download.failure()
    return download.path().read_bytes()
def rows(button):return list(csv.reader(io.StringIO(export(button).decode('utf-8-sig'))))

users=[dict(id=i,name='Studio member '+str(i),email='example'+str(i)+'@example.invalid',
           enabled=i%3!=0,admin=i==1,provider='Cindy',model='Test model',title='Designer') for i in range(1,21)]
settings={'allow_ai':False,'intake':True,'max_mb':1,'providers':{'Cindy':['Test model','Another model'],'Local':['Planner']}}
projects=[dict(id='item-'+str(i),user_id=1,name='Pilot '+str(i)+' '+('Product dashboard' if i%2 else 'Design studio'),
         brief='Summary of the brief',stage='scope_review' if i%2 else 'held',tokens=None,provider='Cindy',
         model='Test model',duration_ms=1000,
         meta=dict(revision=1,video=None,tasks=[dict(role='frontend-agent',name='Assignment '+str(j),
                   status='planned' if j%2 else 'pending',detail='Prototype '+str(j),skills=['react']) for j in range(1,15)],
                   events=[dict(actor='Connector' if j%2 else 'Planner',message='Change '+str(j),
                   created_at='2026-12-15T06:00:00Z') for j in range(1,19)])) for i in range(1,24)]
projects[0]['name']='Pilot 1 '+('VeryLongProjectName'*4)
users[-1]['name']='VeryLongMemberName'*4
def route_api(route):
    request=route.request
    if not local:
        if request.method not in ('GET','HEAD','OPTIONS'):
            errors.append('Unexpected network write')
            return route.abort()
        return route.continue_()
    url=urlsplit(request.url); path=url.path
    if path=='/api/openapi.json':return route.continue_()
    if path=='/api/site':
        data={}
    elif path=='/api/admin/control':
        data=dict(revision=0,site={},cindy={},integrations=[],audit=[])
    elif path=='/api/session':
        data={'user':None if '/login' in page.url else users[0],'settings':settings,'csrf':'fixture'}
    elif path=='/api/projects' and request.method=='GET':
        active=parse_qs(url.query).get('selected',['item-1'])[0]
        data=[p if p['id']==active else {k:v for k,v in p.items() if k not in ['brief','meta']} for p in projects]
    elif path=='/api/admin':
        data=dict(users=users,projects=projects,settings=settings)
    elif path=='/api/profile':
        writes.append(request.post_data_json)
        data=dict(user={**users[0],**writes[-1]},settings=settings)
    else:
        errors.append('Unexpected request '+path)
        return route.abort()
    route.fulfill(json=data)

with sync_playwright() as w:
    browser=(w.chromium.launch(channel='chrome',args=['--enable-unsafe-swiftshader']) if opt.browser=='chrome'
             else getattr(w,opt.browser).launch())
    page=browser.new_page(viewport=dict(width=1280,height=880),service_workers='block',accept_downloads=True)
    page.set_default_timeout(40000)
    page.set_default_navigation_timeout(65000)
    page.on('pageerror',lambda e:errors.append(str(e)[:180]))
    page.on('response',lambda r: errors.append(str(r.status)+' '+urlsplit(r.url).path) if r.status>=400 else None)
    if local:
        for pattern in ('**/api/site','**/api/admin/control','**/api/session','**/api/projects?*','**/api/admin?*','**/api/profile'):
            page.route(pattern,route_api)
        # A project page opens its prompt sessions. One empty session is enough here.
        page.route(re.compile(r'/api/projects/[^/]+/sessions(/sample)?$'),lambda route:route.fulfill(
            json={'id':'sample','model':'Test model','messages':[]} if route.request.url.endswith('/sample') else [{'id':'sample','model':'Test model'}]))
    else:page.route('**/api/**',route_api)
    try:
        open_route('/office','.fo-badge')
        check(page.locator('canvas').count()==1 and page.locator('.fo-badge').count()==29,'3D office and all 29 employee labels')
        page.mouse.move(94,220)
        page.wait_for_function("parseFloat(document.querySelector('#studio-ambient').style.getPropertyValue('--beam-x')) < 10")
        btn('Pause background motion').click()
        check(page.locator('#studio-ambient').get_attribute('data-paused')=='true','Pointer response and pause')
        page.reload(wait_until='domcontentloaded')
        btn('Resume background motion').click()
        page.emulate_media(reduced_motion='reduce')
        page.wait_for_function("document.querySelector('#studio-ambient').dataset.paused==='true'")
        check(page.locator('[data-motion-control]').is_disabled(),'Pause persists and reduced motion wins')
        page.emulate_media(reduced_motion='no-preference')
        btn('Team roster').click()
        page.get_by_label('Filter by department',exact=True).select_option(label='Engineering')
        check(page.get_by_label('Filter by department',exact=True).input_value()=='Engineering','Office department dropdown')
        page.keyboard.press('Escape')
        screen_set('office')
        page.set_viewport_size(dict(width=390,height=844))
        btn('Toggle menu').click()
        check(page.locator('#site-nav').is_visible(),'Touch-sized mobile menu opens')
        page.keyboard.press('Escape')
        check(not page.locator('#site-nav').is_visible() and btn('Toggle menu').evaluate('n=>n===document.activeElement'),'Escape dismisses menu and restores focus')
        page.locator('#team h2').evaluate("e=>e.scrollIntoView({behavior:'instant'})")
        team=region('Agents')
        btn('Next Agents page').click()
        check(team.locator('.results').inner_text().startswith('7'),'Agent directory page two')
        page.get_by_label('Agents group').select_option('Engineering')
        check(team.locator('details').count()==6 and 'of 10' in team.inner_text(),'Filter resets to first page')
        page.get_by_label('Agents rows per page').select_option('12')
        check(team.locator('details').count()==10,'Page size changes')
        page.get_by_label('Filter agents and skills').fill('no-results-0987')
        check(team.locator('details').count()==0,'No-match state')
        team.get_by_text('Reset',exact=True).click()
        page.get_by_label('Agents group').select_option('Engineering')
        page.get_by_label('Agents rows per page').select_option('6')
        data=rows(team.locator('.csv'))
        check(len(data)==11 and all(r[1]=='Engineering' for r in data[1:]),'Filtered CSV includes every matching page')
        team.locator('summary').first.click()
        check(team.locator('details[open]').count()==1,'Role details open')
        shot('directory-390')
        open_route('/login','input[name=email]')
        screen_set('login')
        open_route('/architecture.html','#filter')
        screen_set('architecture')
        page.locator('#nextPage').click()
        check(page.locator('#place').inner_text()=='2 / '+str((page.locator('.roles details').count()+7)//8),'Offline architecture directory pagination')
        page.locator('#filter').fill('Connector')
        check(page.locator('.roles details:visible').count()>0,'Architecture search')
        # The live checklist is hidden. Its downloadable copy keeps the same rows and filter.
        open_route('/requirements-review.html','#rows article')
        screen_set('progress')
        page.locator('#milestone-filter').select_option('verified')
        check(page.locator('#rows article:visible').count()==page.locator('#rows .verified').count(),'Milestone filter')
        open_route('/swagger.html','.swagger-ui .opblock')
        page.locator('.opblock-summary-control').first.click()
        screen_set('api')
        for name,path in [('verification','/verification/'),('office-evidence','/verification/office.html')]:
            open_route(path,'h1')
            screen_set(name)
        if local:
            open_route('/profile','select[name=model]')
            screen_set('profile')
            page.locator('[name=provider]').select_option('Local')
            check(page.locator('select[name=model]').input_value()=='Planner','Provider changes available models')
            btn('Save profile').click()
            page.get_by_text('Profile saved').wait_for()
            check(writes[-1]['model']=='Planner','Profile save payload')
            open_route('/admin', '.provider-file')
            screen_set('admin')
            members=region('Members')
            btn('Next Members page').click()
            page.get_by_label('Members status').select_option('Disabled')
            check(len(rows(members.locator('.csv')))==7,'Filtered member export')
            page.get_by_label('Project activity stage').select_option('held')
            check(len(rows(region('Project activity').locator('.csv')))==12,'Admin project filter and export')
            provider=page.locator('.provider-file input[type=file]')
            def select_file(locator,name,data):locator.set_input_files(dict(name=name,mimeType='application/json',buffer=data))
            select_file(provider,'bad.json',b'{"test": 42}')
            page.locator('.provider-file [role=alert]').wait_for()
            select_file(provider,'routes.json',b'{"Local":["Red","Blue"]}')
            page.locator('.provider-file [role=status]').wait_for()
            check(json.loads(export(btn('Export JSON')))=={'Local':['Red','Blue']} and len(writes)==1,
                  'Invalid JSON rejected, valid JSON round-trips without saving')
            open_route('/app','.private-floor canvas')
            screen_set('projects')
            btn('Next Projects page').click()
            rail=region('Projects')
            rail.get_by_role('button',name='Pilot 7',exact=False).first.click()
            page.wait_for_function("document.querySelector('[aria-label=\"Active project\"]')?.value==='item-7'")
            page.get_by_label('Active project').select_option('item-3')
            page.wait_for_function("document.querySelector('#project-details h2')?.textContent.startsWith('Pilot 3')")
            check(True,'Project picker and paginated workspace list switch the same project')
            page.get_by_label('Projects stage').select_option('held')
            check(len(rows(rail.locator('.csv')))==12,'Workspace filter exports 11 matching records')
            page.get_by_label('Assignments status').select_option('planned')
            check(len(rows(region('Assignments').locator('.csv')))==8,'Assignment export includes both pages')
            page.get_by_label('Activity actor').select_option('Connector')
            check('of 9' in region('Activity').inner_text(),'Activity actor filtering')
            check(page.locator('.downloads a[download]').count()==7,'All seven document links use downloads')
            page.locator('.new-project').click()
            page.locator('input[name=source]').wait_for()
            screen_set('new')
            page.locator('[name=name]').fill('Sample project')
            source=page.locator('[name=source]')
            select_file(source,'wrong.xyz',b'x')
            check(not source.evaluate('n=>n.validity.valid'),'Invalid extension rejected')
            select_file(source,'oversize.pdf',b'x'*1048577)
            check(not source.evaluate('n=>n.validity.valid'),'Oversize import rejected')
            select_file(source,'brief.md',b'Build the scheduling panel')
            btn('Create workspace').click()
            page.locator('.private-floor canvas').wait_for()
            check(len(writes)==2 and b'brief.md' in writes[-1] and b'Build the scheduling panel' in writes[-1],
                  'Valid brief sent as multipart data')
        check(not errors,'No runtime or HTTP errors')
    except Exception as error:
        errors.append(str(error)[:650])
        try:shot('failure')
        except Exception:pass
        raise
    finally:
        receipt()
        print('FINISH',opt.browser,len(checks),errors,flush=True)
        browser.close()
        if local:server.shutdown();server.server_close()
