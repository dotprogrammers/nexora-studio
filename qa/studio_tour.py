"""Read-only verification of the public Studio tour and portable office."""
import argparse,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

here=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument('--origin',default='https://studio.cuteadmoa.site')
parser.add_argument('--browser',choices=('chrome','webkit'),default='chrome')
parser.add_argument('--network-timeout-ms',type=int,default=60000,help='Limit for loading the page, film and caption track')
args=parser.parse_args()
meta=json.loads((here/'web/src/tour-chapters.json').read_text())
roles=json.loads((here/'web/src/catalog.json').read_text())['roles']
cue_count=(here/'web/public/studio-tour.vtt').read_text().count(' --> ')
assert cue_count>=len(meta)
scripts=json.loads((here/'docs/media/walkthrough.json').read_text())
assert len(meta)>=24 and [c['id'] for c in meta]==[row[0] for row in scripts] and len({c['id'] for c in meta})==len(meta)
assert all(x['end']==y['start'] for x,y in zip(meta,meta[1:]))
with sync_playwright() as playwright:
    browser=playwright.chromium.launch(channel='chrome',args=['--enable-unsafe-swiftshader']) if args.browser=='chrome' else playwright.webkit.launch()
    ctx=browser.new_context(viewport={'width':1440,'height':980},reduced_motion='reduce',service_workers='block')
    p=ctx.new_page()
    p.set_default_timeout(45000)
    p.set_default_navigation_timeout(args.network_timeout_ms)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('response',lambda r:errors.append(str(r.status)) if r.status>=400 else None)
    p.goto((here/'web/dist/full-office.html').as_uri(),wait_until='domcontentloaded')
    expect(p.locator('[data-seat-id]')).to_have_count(len(roles),timeout=20000)
    expect(p.locator('.fo-badge')).to_have_count(len(roles),timeout=30000)
    p.locator('.fo-play').click()
    p.get_by_role('button',name='Active only',exact=True).click()
    p.wait_for_function('''() => {const canvas=document.querySelector('.fo-stage canvas');
      const n=+document.querySelector('.fo-counts b').textContent;
      return n>0 && n<10 && +canvas?.dataset.people===n && n===document.querySelectorAll('.fo-badge').length}''')
    p.locator('.fo-play').click()
    expect(p.locator('.fo-wait')).to_contain_text('No active agents')
    p.get_by_role('button',name='Show everyone',exact=True).click()
    expect(p.locator('.fo-badge')).to_have_count(len(roles),timeout=30000)
    seen=set()
    for i in range(25):
        seen.update(p.locator('.fo-badge[data-status="Paused"]').evaluate_all('nodes=>nodes.map(n=>n.dataset.employee)'))
        next_step=p.get_by_role('button',name='Next step',exact=True)
        if next_step.is_disabled():break
        next_step.evaluate('el=>el.click()')
        p.wait_for_timeout(100)
    missing={r['id'] for r in roles}-seen
    assert not missing,missing
    print('PASS portable office, active team, pause, all specialists',len(seen),flush=True)
    p.goto(args.origin.rstrip('/')+'/#tour',wait_until='domcontentloaded')
    expect(p.locator('.guided-tour option')).to_have_count(len(meta),timeout=30000)
    for w in (1440,1024,768,390,320):
        p.set_viewport_size({'width':w,'height':900})
        p.wait_for_timeout(320)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),w
    p.set_viewport_size({'width':1024,'height':990})
    p.locator('.guided-tour').evaluate("e=>e.scrollIntoView({behavior:'instant'})")
    video=p.locator('.guided-tour video')
    video.evaluate('v=>{v.muted=true}')
    p.locator('.guided-tour select').select_option(index=16)
    p.wait_for_function('''t=>{const v=document.querySelector('.guided-tour video');return !v.seeking&&v.currentTime>t&&v.readyState>=2}''',arg=meta[16]['start'],timeout=args.network_timeout_ms)
    video.evaluate('v=>v.pause()')
    p.wait_for_function('''count=>{const track=document.querySelector('.guided-tour track').track;return track.mode==='showing'&&track.cues?.length===count}''',arg=cue_count,timeout=args.network_timeout_ms)
    opening=video.evaluate("v=>v.querySelector('track').track.cues[0].text")
    assert 'Welcome to Nexora Studio.' in ' '.join(opening.split()),opening
    cc=p.get_by_role('button',name='English captions')
    expect(cc).to_have_attribute('aria-pressed','true')
    cc.click()
    expect(cc).to_have_attribute('aria-pressed','false')
    assert video.evaluate("v=>v.querySelector('track').track.mode!=='showing'")
    cc.click()
    expect(cc).to_have_attribute('aria-pressed','true')
    assert video.evaluate("v=>v.querySelector('track').track.mode==='showing'")
    values=video.evaluate('v=>[v.duration,v.videoWidth,v.videoHeight,v.querySelector(\'track\').track.cues.length]')
    assert abs(values[0]-meta[-1]['end'])<.5 and values[1:3]==[1440,900],values
    p.locator('.tour-index button').last.click()
    expect(p.locator('.guided-tour select')).to_have_value('17')
    p.locator('.tour-index button').first.click()
    expect(p.locator('.guided-tour select')).to_have_value('16')
    assert not errors,errors
    print('PASS responsive video, chapter seeking, player navigation and captions',values,args.browser,flush=True)
    browser.close()
