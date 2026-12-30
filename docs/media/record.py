"""Re-record the tour and replays, including posters, spoken audio and accessible tracks."""
import argparse
import base64
import json
import shutil
import subprocess
import tempfile
import time
import wave
from pathlib import Path

from playwright.sync_api import sync_playwright

from graphics import artwork
from narration import FPS, RATE, narrate, scripts, subtitles
from scenes import BUILDING, prepare
from studio_capture import BRAND, DIST, PUBLIC, ROOT, RUNS, Studio

CACHE = ROOT/'.cache/nexora'
AUDIO = CACHE/'audio'
SHOTS = CACHE/'shots'


def ffmpeg(*args):
    subprocess.run(['ffmpeg','-nostdin','-loglevel','error','-y',*map(str,args)],check=True)


def capture(studio, events, duration, work):
    """Time the *actual* viewport captures so slow GPU frames never delay narration."""
    page = studio.page
    cdp = studio.context.new_cdp_session(page)
    frames=[]
    pending=list(events)
    acknowledgments=[]
    def receive(data):
        acknowledgments.append(data['sessionId'])
        now = time.monotonic() - zero
        if frames and (now >= duration or now-frames[-1][0] < .75/FPS):
            return
        frame = work/f'{len(frames):05d}.jpg'
        frame.write_bytes(base64.b64decode(data['data']))
        frames.append((now if frames else 0,frame))
    zero=time.monotonic()
    cdp.on('Page.screencastFrame',receive)
    cdp.send('Page.startScreencast',{'format':'jpeg','quality':92,'everyNthFrame':1})
    while time.monotonic()-zero < duration:
        while acknowledgments:
            cdp.send('Page.screencastFrameAck',{'sessionId':acknowledgments.pop(0)})
        while pending and pending[0][0]*duration<=time.monotonic()-zero:
            _,action=pending.pop(0)
            action()
        page.wait_for_timeout(8)
    cdp.send('Page.stopScreencast')
    cdp.detach()
    if not frames:
        raise ValueError('No frames captured')
    if pending or studio.errors:
        raise RuntimeError((len(pending),studio.errors))
    manifest=work/'capture.ffconcat'
    with manifest.open('w') as out:
        out.write('ffconcat version 1.0\n')
        for i,(at,frame) in enumerate(frames):
            stop=frames[i+1][0] if i+1<len(frames) else duration
            out.write(f"file '{frame.name}'\nduration {max(.001, stop-at):.6f}\n")
        out.write(f"file '{frames[-1][1].name}'\n")
    print(f'  {len(frames)} captures in {duration:.2f} seconds',flush=True)
    return manifest


def render(studio, events, duration, work):
    """Step the page one film frame at a time. A heavy 3D scene then moves smoothly on any computer."""
    cdp=studio.context.new_cdp_session(studio.page)
    pending=list(events)
    count=round(duration*FPS)
    started=time.monotonic()
    with (work/'capture.ffconcat').open('w') as manifest:
        manifest.write('ffconcat version 1.0\n')
        for index in range(count):
            while pending and pending[0][0]*count<=index:
                pending.pop(0)[1]()
            studio.step(1000/FPS)
            name=f'{index:05d}.jpg'
            shot=cdp.send('Page.captureScreenshot',{'format':'jpeg','quality':93})
            (work/name).write_bytes(base64.b64decode(shot['data']))
            manifest.write(f"file '{name}'\nduration {1/FPS:.6f}\n")
        manifest.write(f"file '{name}'\n")
    cdp.detach()
    if pending or studio.errors:
        raise RuntimeError((len(pending),studio.errors))
    print(f'  {count} frames drawn in {time.monotonic()-started:.0f} seconds',flush=True)
    return work/'capture.ffconcat'


def record(browser, key, index, title, frames, total):
    stepped=key in BUILDING
    studio=Studio(browser,910 if key in RUNS else 810,artwork=SHOTS,stepped=stepped)
    try:
        events=prepare(studio,key)
        artwork(browser,studio,SHOTS,key,index,title,total)
        if key in RUNS:
            # Also replace the on-page poster so the film never contains the previous release.
            poster=base64.b64encode((SHOTS/(key+'-cover.jpg')).read_bytes()).decode()
            studio.page.locator('.run-recording video').evaluate(
                "(v,p)=>{v.poster='data:image/jpeg;base64,'+p}",poster)
            # Restart after producing the cover so the replay starts from an empty room.
            studio.button('Restart this run').evaluate('e=>e.click()')
        with tempfile.TemporaryDirectory(dir=SHOTS) as td:
            work=Path(td)
            manifest=(render if stepped else capture)(studio,events,frames/FPS,work)
            inputs=['-f','concat','-safe','1','-i',manifest,'-i',SHOTS/(key+'-rail.png')]
            # The title bar is outside the recorded viewport. Do not cover controls or crop the UI.
            graph=(f'[0:v]fps={FPS},tpad=stop_mode=clone:stop_duration=1,setsar=1,format=yuv420p,pad=iw:ih+90[ui];'
                   '[ui][1:v]overlay=0:H-h:repeatlast=1')
            if key=='office' or key in RUNS:
                inputs+=['-loop','1','-framerate',FPS,'-i',SHOTS/(key+'-cover.jpg')]
                hold=1.65 if key=='office' else 1.18
                graph+=f'[framed];[2:v]format=yuva420p,fade=t=out:st={hold}:d=0.55:alpha=1[intro];[framed][intro]overlay=shortest=1'
            ffmpeg(*inputs,'-filter_complex',graph+'[film]','-map','[film]','-an','-frames:v',frames,
                   # The film joins its chapters without encoding again, so all of them need the same settings.
                   # The rate limit keeps the walk through the building small enough for the web.
                   '-c:v','libx264','-threads','4','-crf',23,'-maxrate','2600k','-bufsize','5200k','-pix_fmt','yuv420p','-preset','slow',
                   '-g',FPS*2,'-video_track_timescale',25000,'-map_metadata','-1',work/'clip.mp4')
            (work/'clip.mp4').replace(SHOTS/(key+'.mp4'))
    finally:
        studio.close()


def package(rows, meta, name, title, target, cover, tour=False):
    """Mux one continuous AAC stream and soft captions. Keep external WebVTT for HTML players."""
    records=[meta[row[0]] for row in rows]
    with tempfile.TemporaryDirectory(dir=CACHE) as td:
        work=Path(td)
        chapters=[]
        tags=[';FFMETADATA1']
        with wave.open(str(work/'speech.wav'),'wb') as combined, (work/'clips.txt').open('w') as video:
            combined.setparams((1,2,RATE,0,'NONE','not compressed'))
            cursor=0
            for (key,_,label,_),info in zip(rows,records):
                clip=SHOTS/(key+'.mp4')
                n=int(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries',
                    'stream=nb_frames','-of','default=nokey=1:noprint_wrappers=1',str(clip)]))
                if n!=info['frames']:
                    raise ValueError(f'Re-record {key}. Voice and video lengths differ.')
                video.write(f"file '../shots/{key}.mp4'\n")
                stop=cursor+n
                chapters.append(dict(id=key,title=label,start=cursor/FPS,end=stop/FPS))
                if tour:
                    tags.extend(['[CHAPTER]',f'TIMEBASE=1/{FPS}',f'START={cursor}',f'END={stop}',f'title={label}'])
                with wave.open(str(AUDIO/(key+'.wav'))) as speech:
                    assert speech.getnframes()*FPS==n*RATE
                    combined.writeframes(speech.readframes(speech.getnframes()))
                cursor=stop
        (work/'metadata.txt').write_text('\n'.join(tags)+'\n')
        (work/'captions.vtt').write_text(subtitles(records).rstrip()+'\n')
        # A 1 kHz movie clock keeps QuickTime chapter durations within a signed
        # 32-bit field even with different video, PCM and WebVTT timescales.
        ffmpeg('-f','concat','-safe',0,'-i',work/'clips.txt','-i',work/'speech.wav',
               '-i',work/'captions.vtt','-f','ffmetadata','-i',work/'metadata.txt',
               '-map','0:v:0','-map','1:a:0','-map','2:s:0','-map_metadata','3','-map_chapters','3','-movie_timescale',1000,
               '-metadata','title='+BRAND+' | '+title,'-metadata','artist='+BRAND,
               '-metadata:s:a:0','language=eng','-metadata:s:s:0','language=eng',
               '-metadata:s:s:0','handler_name=English captions','-disposition:s:0','0',
               '-c:v','copy','-c:a','aac','-ar',44100,'-b:a','128k',
               '-af','highpass=f=60,loudnorm=I=-17:TP=-1.5:LRA=7','-c:s','mov_text',
               '-movflags','+faststart',work/'film.mp4')
        (work/'film.mp4').replace(target/(name+'.mp4'))
        (work/'captions.vtt').replace(target/(name+'.vtt'))
        shutil.copyfile(SHOTS/(rows[0][0]+'-cover.jpg'),target/cover)
        if tour:
            (ROOT/'web/src/tour-chapters.json').write_text(json.dumps(chapters,indent=2,ensure_ascii=False)+'\n')
        print(f'{name}: {cursor/FPS:.2f}s, {len(rows)} chapters',flush=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--only',nargs='+',help='Re-record named chapter IDs and/or replay keys only.')
    parser.add_argument('--package',action='store_true',help='Mux a complete set of existing captures. With --only, leave out replays that are not named.')
    args=parser.parse_args()
    SHOTS.mkdir(exist_ok=True,parents=True)
    if not (DIST/'index.html').is_file():
        parser.error('Build web/dist first.')
    scenes,runs=scripts()
    rows=scenes+[(k,None,RUNS[k]['name'],text) for k,text in runs.items()]
    if not args.package:
        narrate(AUDIO)
    meta={key:json.loads((AUDIO/(key+'.json')).read_text()) for key,*_ in rows}
    if not args.package:
        if args.only and set(args.only)-meta.keys():
            parser.error('Unknown scene')
        with sync_playwright() as pw:
            browser=pw.chromium.launch(channel='chrome',args=['--use-angle=metal','--enable-unsafe-swiftshader',
                '--disable-background-timer-throttling','--disable-renderer-backgrounding'])
            try:
                # The tour includes the project replay page. Render all new replay covers first.
                ordered=sorted(enumerate(rows,1),key=lambda entry:entry[1][0] not in RUNS)
                failures=[]
                for index,(key,_,title,_) in ordered:
                    if args.only and key not in args.only:
                        continue
                    print('Recording',key,title,flush=True)
                    try:
                        record(browser,key,index,title,meta[key]['frames'],len(scenes))
                    except Exception as error:
                        print(f'{key}: {error}',flush=True)
                        failures.append(key)
                if failures:
                    raise RuntimeError('Retry these scenes with --only '+' '.join(failures))
            finally:
                browser.close()
    if args.only and not args.package:
        return
    package(scenes,meta,'studio-tour','Guided tour',PUBLIC,'tour-cover.jpg',tour=True)
    for row in rows[len(scenes):]:
        key=row[0]
        if args.only and key not in args.only:
            continue
        package([row],meta,key,RUNS[key]['name']+' project replay',PUBLIC/'runs',key+'.jpg')


if __name__=='__main__':
    main()
