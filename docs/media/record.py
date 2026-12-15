"""Record the public Studio UI from a production build on macOS. No session or project data is used."""
from pathlib import Path
import functools,http.server,subprocess,tempfile,threading,time,wave,sys,re,os,shutil,json
import imageio_ffmpeg
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[2]
public=repo/'web/public'
ff=imageio_ffmpeg.get_ffmpeg_exe()
def run(*args): subprocess.run([ff,'-hide_banner','-y','-loglevel','error',*map(str,args)],check=True)
def stamp(n):
 ms=round(n*1000);return f'00:{ms//60000:02d}:{ms//1000%60:02d}.{ms%1000:03d}'
chapters=[
 'Welcome to Riseup Labs Studio. Each person represents one working agent.',
 'Watch the headcount change as the design team takes over the field inspection app.',
 'At the engineering desk, the team plans how to sync work after a connection drops.',
 'The system map connects each team to its tools. Private work starts with a brief and your approval.',
 'Quality, security and compliance checks need evidence. Production has its own approval step.',
 'Open an agent to see its responsibilities, handoff and original skill sources.',
 'Use the delivery report to see what is verified, what is in progress, and what still needs a connection.'
]
with tempfile.TemporaryDirectory() as td:
 temp=Path(td);parts=[];vtt='WEBVTT\n\n';end=0
 for i,line in enumerate(chapters):
  a=temp/f'{i}.aiff';w=temp/f'{i}.wav'
  subprocess.run(['say','-v','Samantha','-r','166','-o',str(a),line],check=True)
  run('-i',a,'-ar',44100,'-ac',1,'-af','adelay=300,apad=pad_dur=0.68',w)
  with wave.open(str(w)) as f:dur=f.getnframes()/f.getframerate()
  start=end;end+=dur;parts.append((start,end,w))
  words=line.split();mid=len(words)//2;split=start+dur/2
  for l,r,phrase in [(start+.24,split,words[:mid]),(split,end-.30,words[mid:])]:
   vtt+=stamp(l)+' --> '+stamp(r)+'\n'+' '.join(phrase)+'\n\n'
 (public/'studio-tour.vtt').write_text(vtt)
 with wave.open(str(temp/'track.wav'),'wb') as out:
  out.setparams((1,2,44100,0,'NONE','not compressed'))
  for _,_,w in parts:
   with wave.open(str(w)) as f:out.writeframes(f.readframes(f.getnframes()))
 handler=functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(repo/'web/dist'))
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),handler)
 threading.Thread(target=server.serve_forever,daemon=True).start()
 with sync_playwright() as pw:
  b=pw.chromium.launch(channel='chrome',headless=True,args=['--enable-unsafe-swiftshader','--window-size=1440,1000'])
  viewport={'width':1280,'height':720}
  ctx=b.new_context(viewport=viewport)
  p=ctx.new_page();p.goto('http://127.0.0.1:'+str(server.server_port)+'/');p.wait_for_selector('.agent-tag');p.wait_for_timeout(2400)
  p.screenshot(path=str(public/'tour-cover.jpg'),quality=93)
  # Take complete viewport frames. The system Chrome screencast may crop the bottom
  # of the window on a HiDPI display. Use capture timestamps to preserve speech sync.
  import base64
  capture=ctx.new_cdp_session(p)
  frames=[]
  zero=time.monotonic()
  for i,(start,end,_) in enumerate(parts):
   print('Chapter',i,round(start,1),flush=True)
   if i==1:
    p.select_option('select','1');p.get_by_role('button',name='Next handoff').evaluate('el=>el.click()')
   elif i==2:
    p.get_by_role('button',name='Next handoff').evaluate('el=>el.click()')
    p.get_by_role('button',name='Zoom to selected desk').evaluate('el=>el.click()')
   elif i==3:p.evaluate("document.querySelector('#architecture h2').scrollIntoView({behavior:'smooth'})")
   elif i==4:p.locator('.node').nth(3).evaluate('(el)=>el.click()');p.evaluate("document.querySelector('.flowdetail').scrollIntoView({behavior:'smooth',block:'center'})")
   elif i==5:p.evaluate("document.querySelector('.directory details').open=true; document.querySelector('#team h2').scrollIntoView({behavior:'smooth'})")
   elif i==6:p.goto('http://127.0.0.1:'+str(server.server_port)+'/progress.html')
   while time.monotonic()-zero<end:
    stamp_now=time.monotonic()-zero
    jpeg=capture.send('Page.captureScreenshot',{'format':'jpeg','quality':93,'fromSurface':True,
          'clip':dict(x=0,y=0 if i<3 else p.evaluate('Math.round(window.scrollY)'),width=viewport['width'],height=viewport['height'],scale=1),'captureBeyondViewport':True})
    file=temp/f'frame{len(frames):06d}.jpg'
    file.write_bytes(base64.b64decode(jpeg['data']))
    frames.append((stamp_now,file))
    remaining=(.04 if i<3 or stamp_now-start<1.15 else .25)-(time.monotonic()-zero-stamp_now)
    if remaining>0:p.wait_for_timeout(remaining*1000)
  ctx.close();b.close()
 server.shutdown()
 manifest=temp/'capture.ffconcat'
 with manifest.open('w') as out:
  out.write('ffconcat version 1.0\n')
  for idx,(pts,image) in enumerate(frames):
   stop=frames[idx+1][0] if idx+1<len(frames) else end
   out.write(f"file '{image.name}'\nduration {max(.001,stop-pts):.6f}\n")
  out.write(f"file '{frames[-1][1].name}'\n")
 run('-f','concat','-safe',0,'-i',manifest,'-i',temp/'track.wav','-map','0:v','-map','1:a','-vf','fps=25,format=yuv420p','-c:v','libx264','-preset','fast','-crf',18,'-c:a','aac','-b:a','160k','-movflags','+faststart','-shortest',public/'studio-tour.mp4')
 print('Recorded',round(end,2),'seconds from',len(frames),'full frames',flush=True)
