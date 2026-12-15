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
 'Welcome to Riseup Labs Studio. Pick a sample project to explore the office.',
 'Here, the design team maps a field inspection app for people on the move.',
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
  b=pw.chromium.launch(channel='chrome',headless=True,args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
  viewport={'width':1440,'height':810}
  ctx=b.new_context(viewport=viewport,record_video_dir=td,record_video_size=viewport)
  p=ctx.new_page();p.goto('http://127.0.0.1:'+str(server.server_port)+'/');p.wait_for_selector('canvas');p.wait_for_timeout(1600)
  p.screenshot(path=str(public/'tour-cover.jpg'),quality=93)
  zero=time.monotonic()
  for i,(start,end,_) in enumerate(parts):
   print('Chapter',i,round(start,1),flush=True)
   if i==1:
    p.select_option('select','1');p.locator('.desks button').nth(1).click()
   elif i==2:p.locator('.desks button').nth(2).click()
   elif i==3:p.evaluate("document.querySelector('#architecture h2').scrollIntoView({behavior:'smooth'})")
   elif i==4:p.locator('.node').nth(3).evaluate('(el)=>el.click()');p.evaluate("document.querySelector('.flowdetail').scrollIntoView({behavior:'smooth',block:'center'})")
   elif i==5:p.evaluate("document.querySelector('.directory details').open=true; document.querySelector('#team h2').scrollIntoView({behavior:'smooth'})")
   elif i==6:p.goto('http://127.0.0.1:'+str(server.server_port)+'/progress.html')
   p.wait_for_timeout(max(30,(end-(time.monotonic()-zero))*1000))
  p.wait_for_timeout(500);v=p.video;ctx.close();source=v.path();b.close()
 server.shutdown()
 info=subprocess.run([ff,'-i',str(source)],capture_output=True,text=True).stderr
 m=re.search(r'Duration: (\d+):(\d+):([\d.]+)',info)
 length=int(m[1])*3600+int(m[2])*60+float(m[3])
 run('-ss',max(0,length-end-.6),'-i',source,'-i',temp/'track.wav','-map','0:v','-map','1:a','-vf','fps=25,format=yuv420p','-c:v','libx264','-preset','fast','-crf',18,'-c:a','aac','-b:a','160k','-movflags','+faststart','-shortest',public/'studio-tour.mp4')
 print('Recorded',round(end,2),'seconds',flush=True)
