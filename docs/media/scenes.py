"""Chapter choreography. Interact only with the built app and its offline demo fixtures."""
import json

from studio_capture import ROOT, RUNS, PUBLIC, fixture

BUILDING = ('office','gate','welcome','elevator','departments','infrastructure','break','executive','walk','focus','working')


def building(studio, key, move, events):
    """Scenes inside the 3D building. Times are seconds, matched to the sentences in walkthrough.json."""
    p, button = studio.page, studio.button
    seconds = json.loads((ROOT/'.cache/nexora/audio'/(key+'.json')).read_text())['frames']/25
    locator = lambda css: p.locator(css).first

    def at(time, el, *action):
        move(time/seconds, el, *action)

    def settle():
        # The camera has arrived and the storeys rest in place.
        studio.rest(300)
        for _ in range(200):
            if p.evaluate("document.querySelector('.fo-stage canvas').dataset.still==='true'"):
                break
            studio.rest(100)
        else:
            raise TimeoutError('The camera did not arrive')
        studio.rest(900)

    def room(name):
        return locator('.fo-room-list').get_by_role('button',name=name,exact=True)

    def enter(name):
        button('Rooms').click()
        room(name).click()
        settle()

    def jump(time, name):
        """Open the room directory and choose a room."""
        at(time, button('Rooms'))
        at(time+.65, room(name))

    def hold(time, code, duration):
        # Walk or turn with the keyboard, without blocking the capture.
        events.append((time/seconds, lambda: p.evaluate("""([code,ms])=>{
          const fire=type=>document.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true}))
          fire('keydown'); setTimeout(()=>fire('keyup'),ms)
        }""",[code,round(duration*1000)])))

    studio.hold()
    if key not in ('office','focus','working'):
        # The rooms fill the whole picture.
        button('Focus').click()
        studio.rest(700)

    if key=='office':
        at(2.9, button('Rotate right'))
        at(4.6, button('Rotate left'))
        at(8.6, locator('.fo-counts span'),'hover')
        at(10.6, button('Active only'))
        at(12.7, button('Show everyone'))
    elif key=='gate':
        at(.6, button('Start walkthrough'))
        at(4.7, button('Next stop'))
        at(8.4, button('Next stop'))
    elif key=='welcome':
        enter('Reception lounge')
        at(3, button('Next stop'))
        jump(6.7, 'Security center')
        at(9.7, button('Next stop'))
    elif key=='elevator':
        button('Floor G · Welcome').click()
        settle()
        button('Walk freely').click()
        settle()
        at(1, button('Elevator to 1 · Departments'))
    elif key=='departments':
        at(.9, button('Floor 1 · Departments'))
        at(4, locator('.fo-room-sign[data-room="dept-engineering"]'))
        jump(6.5, 'Assurance')
        at(9.1, button('Next stop'))
    elif key=='infrastructure':
        enter('Server hall')
        at(.5, locator('.fo-views button:nth-child(2)'))
        jump(3.3, 'Operations center')
        at(9.2, button('Next stop'))
    elif key=='break':
        enter('Gaming arena')
        at(2.6, button('Next stop'))
        jump(5.4, 'Coffee lounge')
        at(6.9, locator('.fo-views button:nth-child(2)'))
        at(9.1, button('Next stop'))
    elif key=='executive':
        enter('CEO office')
        jump(2.6, 'Boardroom')
        jump(6.8, 'Sky terrace')
        at(10.2, locator('.fo-views button:last-child'))
    elif key=='walk':
        button('Floor 4 · Games and coffee').click()
        settle()
        at(.6, button('Walk freely'))
        hold(2.5, 'KeyW', 1.1)
        hold(3.5, 'ArrowLeft', .82)
        hold(4.4, 'KeyW', 1.4)
        at(6.9, button('Walk to Coffee lounge'))
        hold(9.2, 'ArrowRight', .5)
    elif key=='focus':
        at(1.3, locator('[data-employee="software-architect-agent"].fo-badge'))
        at(5.9, button('View desk'))
        at(8.4, button('Zoom in'))
        at(9.1, button('Zoom in'))
        at(10.5, button('Reset view'))
    elif key=='working':
        at(.9, button('Team roster'))
        at(2.8, locator('[aria-label="Search roster"]'),'type','design')
        at(5, button('Reset roster filters'))
        at(6, locator('[aria-label="Filter by department"]'),'select',2)
        at(8, locator('[aria-label="Employees per page"]'),'select','5')
        at(10.3, button('Reset roster filters'))
        at(11.5, button('Close roster'))


def prepare(studio, key):
    p, button = studio.page, studio.button
    locator = lambda css: p.locator(css).first
    heading = lambda text: p.get_by_role('heading',name=text,exact=True).first
    events = []

    def scroll(el,top=110,instant=False):
        el.evaluate("""(el, [top,instant]) => window.scrollTo({
          top:window.scrollY+el.getBoundingClientRect().top-top, behavior:instant?'instant':'smooth'
        })""",[top,instant])

    def frame(el,top=110):
        scroll(el,top,True)
        p.wait_for_timeout(120)

    def point(el):
        el.evaluate("""el=>{
          const r=el.getBoundingClientRect()
          const cursor=document.querySelector('#film-pointer')
          const layer=el.closest('dialog[open]')||document.body
          if(cursor.parentNode!==layer)layer.appendChild(cursor)
          cursor.style.opacity=1
          cursor.style.transform='translate('+Math.round(r.left+Math.min(r.width*.62,190))+'px,'+
            Math.round(r.top+r.height*.56)+'px)'
        }""")

    def move(at,el,op='click',value=None):
        if op=='scroll':
            events.append((at,lambda:scroll(el,value or 110)))
            return
        events.append((at-.037,lambda:point(el)))
        def apply():
            p.evaluate("""()=>document.getElementById('film-pointer').animate([
                {filter:'drop-shadow(0 0 1px #67e8f9)'},{filter:'drop-shadow(0 0 14px #67e8f9)'},
                {filter:'drop-shadow(0 0 0px #67e8f9)'}],{duration:380})""")
            if op=='click':
                el.evaluate('el=>el.click()')
            elif op=='fill':
                el.fill(value)
            elif op=='type':
                el.fill('')
                for i in range(1,len(value)+1):
                    # Keep capturing frames while text appears in controlled React inputs.
                    el.evaluate("""(e,[v,i])=>setTimeout(()=>{
                       const proto=e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype
                       Object.getOwnPropertyDescriptor(proto,'value').set.call(e,v.slice(0,i))
                       e.dispatchEvent(new Event('input',{bubbles:true}))
                    },i*33)""",[value,i])
            elif op=='select':
                if isinstance(value,int):
                    el.select_option(index=value)
                else:
                    el.select_option(value)
            elif op=='attach':
                el.set_input_files(PUBLIC/'runs/sources'/value)
            elif op=='hover':
                pass
            else:
                raise KeyError(op)
        events.append((at,apply))

    if key in BUILDING:
        studio.goto('/office','.fo-badge')
        p.wait_for_function("document.querySelectorAll('.fo-badge').length===29 && !!document.querySelector('.fo-stage canvas')")
        p.wait_for_timeout(850)
        building(studio,key,move,events)
    elif key in ('architecture','plugins','directory'):
        studio.goto('/architecture','.arch-board')
        if key=='architecture':
            frame(locator('.arch-tools'),134)
            move(.25,button('Next gate'))
            move(.45,button('Next gate'))
            move(.62,button('Next gate'))
            move(.76,locator('#gate-detail'),'scroll',155)
        elif key=='plugins':
            frame(locator('#aidlc'),145)
            move(.09,locator('#aidlc summary'))
            move(.26,locator('#aidlc select'),'select','feature')
            move(.445,locator('#aidlc summary'))
            move(.52,locator('#connectors summary'))
            move(.68,button('Device Simulator'))
            move(.845,button('Google Drive'))
        else:
            frame(locator('#team h2'),112)
            search=locator('#team input[type=search]')
            move(.13,search,'type','design')
            move(.33,locator('#team details summary'))
            move(.465,locator('#team .records'),'scroll',105)
            move(.62,search,'fill','')
            move(.745,locator('#team select[aria-label="Agents group"]'),'select',2)
            move(.90,locator('#team .csv'),'hover')
    elif key=='lab':
        studio.goto('/engineering','.eng-validation.is-valid')
        frame(locator('.eng-toolbar'),105)
        move(.16,locator('.eng-service-card select'),'hover')
        move(.33,button('Map preview'))
        move(.475,locator('.eng-wave-buttons'),'scroll',120)
        move(.635,locator('.eng-map-node:has-text("observations")'))
        move(.81,locator('.eng-map-node:has-text("synchronization")'))
    elif key=='replays' or key in RUNS:
        run=RUNS.get(key,RUNS['sop'])
        studio.goto('/project-runs?case='+run['key'],'.agent-tag')
        p.wait_for_function("!!document.querySelector('.office-stage canvas')")
        p.wait_for_timeout(420)
        if key=='replays':
            move(.20,locator('.run-switch button:nth-child(2)'))
            move(.425,locator('.run-switch button:nth-child(3)'))
            move(.665,locator('#run-evidence'),'scroll',92)
            move(.862,locator('.run-recording .actions'),'hover')
        else:
            # Replay the app's own captured events. No account, new project or live job.
            button('Restart this run').evaluate('e=>e.click()')
            move(.147,locator('.floor-now'),'hover')
            move(.29,locator('.agent-tag[data-occupied=true]'))
            move(.40,locator('.look-closer'))
            move(.595,locator('.look-closer'))
            move(.70,locator('.floor-log'),'hover')
            if key=='sop':
                move(.84,locator('.floor-now'),'hover')
            else:
                move(.875,locator('.run-content'),'scroll',140)
    elif key=='login':
        studio.goto('/login','.demo-access')
        move(.12,button('Demo user'),'hover')
        move(.265,button('Demo admin'),'hover')
        move(.44,button('Demo admin'))
        move(.63,button('Reset demo'),'hover')
        move(.76,button('Exit demo'))
        move(.92,locator('.access-page h1'),'hover')
    elif key in ('profile','intake','private','plan','blueprint','starter','feedback','documents'):
        studio.project=fixture('awaiting_harness' if key=='starter' else 'scope_review')
        if key=='profile':
            studio.goto('/profile','input[name="name"]')
            move(.13,locator('input[name="name"]'),'type','Morgan Avery')
            move(.31,locator('select[name="provider"]'),'hover')
            move(.425,locator('select[name="model"]'),'select',1)
            move(.78,locator('input[name="current_password"]'),'scroll',295)
        else:
            studio.goto('/app','.eng-starter')
            locator('.agent-tag').wait_for()
            if key=='intake':
                move(.09,locator('.new-project'))
                move(.19,locator('input[name="name"]'),'type','Orchard log')
                move(.32,locator('textarea[name="brief"]'),'type','Save orchard visits offline, then sync changes when the connection returns.')
                move(.63,locator('input[name="source"]'),'attach','Canopy-Log-PRD.md')
                move(.8,locator('.source-field'),'scroll',240)
            elif key=='private':
                move(.16,locator('[aria-label="Active project"]'),'hover')
                move(.37,p.locator('.agent-tag').nth(2))
                move(.57,locator('.look-closer'))
                move(.815,locator('.look-closer'))
            elif key=='plan':
                frame(heading('Assignments'),126)
                move(.15,locator('[aria-label="Search Assignments"]'),'type','mobile')
                move(.35,heading('Field notes'),'scroll',160)
                move(.51,locator('#project-details .chips'),'hover')
                move(.685,button('Hold'),'hover')
                move(.875,button('Approve scope'),'hover')
            elif key=='blueprint':
                frame(locator('.eng-wave-buttons'),153)
                move(.24,locator('.eng-map-node:has-text("media")'))
                move(.41,locator('.eng-map-node:has-text("synchronization")'))
                move(.55,locator('.eng-service-detail'),'scroll',116)
                move(.73,locator('.eng-checks summary'))
                move(.83,locator('.eng-checks'),'scroll',166)
            elif key=='starter':
                frame(locator('.eng-starter'),170)
                move(.21,button('Review starter request'))
                move(.45,locator('.eng-confirm input'))
                move(.64,locator('.eng-confirm code'),'hover')
                move(.82,locator('.eng-confirm strong'),'hover')
            elif key=='feedback':
                frame(heading('Request a change'),135)
                move(.18,locator('textarea[name="text"]'),'type','Add a conflict review before merging changes from two field teams.')
                move(.47,button('Send feedback'),'hover')
                move(.67,button('Edit service blueprint'))
                move(.79,locator('.eng-toolbar'),'scroll',205)
            else:
                frame(heading('Project documents'),155)
                move(.17,locator('a[download="project-brief.pdf"]'),'hover')
                move(.32,locator('a[download="api-reference.pdf"]'),'hover')
                move(.48,locator('a[download="presentation.html"]'),'hover')
                move(.65,button('Create narrated briefing'),'hover')
                move(.86,locator('a[download="manifest.json"]'),'hover')
    elif key in ('admin','frontend','cindy','connectors','stores','audit','members','activity'):
        studio.demo('admin')
        if key=='admin':
            move(.23,locator('.dash-role'),'hover')
            move(.495,button('Frontend'),'hover')
            move(.68,button('AI providers'),'hover')
            move(.846,button('Connectors'),'hover')
        elif key=='frontend':
            frame(button('Frontend'),103)
            move(.185,locator('[aria-label="Office heading"]'),'type','The project office')
            move(.415,locator('[aria-label="Brand name"]'),'hover')
            move(.65,heading('Public sections'),'hover')
            move(.822,locator('.cc-preview'),'hover')
        elif key=='cindy':
            frame(button('Frontend'),140)
            move(.13,button('Cindy review'))
            move(.42,heading('Cindy review policy'),'hover')
            move(.70,button('AI providers'))
        elif key in ('connectors','stores'):
            frame(button('Frontend'),100)
            button('Connectors').evaluate('e=>e.click()')
            field=locator('[aria-label="Search connectors"]')
            field.wait_for()
            if key=='connectors':
                move(.14,field,'type','Drive')
                move(.365,locator('.cc-list button'))
                move(.62,locator('.cc-editor'),'hover')
                move(.82,field,'fill','')
            else:
                move(.11,field,'type','Google Play')
                move(.27,locator('.cc-list button'))
                move(.477,field,'type','App Store')
                move(.67,locator('.cc-list button'))
                move(.84,locator('.cc-editor'),'hover')
        elif key=='audit':
            frame(button('Frontend'),105)
            move(.085,button('Audit log'))
            move(.271,button('Next audit page'))
            move(.45,locator('[aria-label="Audit action"]'),'select',1)
            move(.615,locator('[aria-label="Audit actor"]'),'hover')
            move(.75,locator('[aria-label="Audit entries per page"]'),'select',1)
        elif key=='members':
            frame(locator('#settings'),125)
            move(.15,locator('[name="intake"]'),'hover')
            move(.325,locator('input[name="max_mb"]'),'hover')
            move(.49,locator('#members'),'scroll',132)
            move(.66,locator('[aria-label="Members Role"]'),'select',1)
            move(.83,locator('[aria-label="Search Members"]'),'hover')
        else:
            frame(locator('#reports'),115)
            move(.14,locator('[aria-label="Project activity Owner"]'),'select',1)
            move(.31,locator('[aria-label="Project activity stage"]'),'hover')
            move(.46,locator('[aria-label="Project activity Provider"]'),'hover')
            move(.57,locator('[aria-label="Project activity Model"]'),'hover')
            move(.69,locator('[aria-label="Export filtered Project activity as CSV"]'),'hover')
            move(.82,locator('#reports + .records .event'),'hover')
    elif key=='swagger':
        studio.goto('/swagger.html','.opblock')
        move(.16,locator('.swagger-ui .info .title'),'hover')
        move(.29,locator('.opblock'),'scroll',165)
        move(.42,locator('.opblock .opblock-summary-control'))
        move(.67,locator('.opblock .responses-wrapper'),'scroll',194)
        move(.885,locator('.opblock .opblock-summary-control'),'scroll',132)
    elif key=='progress':
        studio.goto('/requirements-review.html','.status .verified')
        move(.17,locator('.status .verified'))
        move(.365,locator('.status .building'))
        move(.53,locator('.status .pending'))
        move(.665,locator('article'),'scroll',220)
        move(.828,locator('header'),'scroll',22)
        move(.927,locator('.clear'))
    else:
        raise ValueError(key)
    p.evaluate("""()=>{
      const div=document.createElement('div')
      div.id='film-pointer'
      div.style.cssText='pointer-events:none;position:fixed;left:0;top:0;width:27px;height:32px;z-index:2147483647;transform:translate(720px,600px);opacity:0;transition:transform .38s cubic-bezier(.25,.66,.29,1),opacity .15s'
      div.innerHTML='<svg viewBox="0 0 27 32" style="filter:drop-shadow(0px 2px 2px #10153a88)"><path fill="#7c3aed" stroke="white" stroke-width="2" stroke-linejoin="round" d="M2 2L24 16.5L14.8 18L20.2 28L14.8 30.3L9.7 20.1L3 26Z"/></svg>'
      document.body.append(div)
    }""")
    p.evaluate("document.fonts.ready")
    p.wait_for_timeout(315)
    return sorted(events,key=lambda e:e[0])
