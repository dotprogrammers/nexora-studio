"""Render a private, narrated project briefing on the local Linux worker."""
import sys,os,subprocess,tempfile,textwrap,wave,html
from pathlib import Path
os.environ['OMP_NUM_THREADS']='1'
os.environ['OPENBLAS_NUM_THREADS']='1'
if hasattr(os,'sched_setaffinity'):
    os.sched_setaffinity(0, sorted(os.sched_getaffinity(0))[:2])
import onnxruntime
onnxruntime.disable_telemetry_events()
from piper_tts import PiperVoice
from PIL import Image, ImageDraw, ImageFont
import reportlab
from render import Cleaner,build_model,strict_json
root=Path(reportlab.__file__).parent/'fonts'
def font(n,bold=False):return ImageFont.truetype(str(root/('VeraBd.ttf' if bold else 'Vera.ttf')),n)
def cap(t):
    ms=int(t*1000)
    return f'{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02}.{ms%1000:03}'
def short(text,n):return textwrap.shorten(' '.join(text.split()),width=n,placeholder='…') or 'No summary available'
def run(*args):
    subprocess.run(['/usr/bin/ffmpeg','-loglevel','error','-nostdin','-y',*map(str,args)],check=True,timeout=75)
def make(data,dest):
    m=build_model(data,Cleaner())
    name=short(m['name'],62);stage=m['stage'].replace('_',' ')
    tasks=[short(t[1],44) for t in m['tasks']]
    last=short(m['events'][-1][2],148) if m['events'] else 'There are no recorded events yet.'
    brief=short(m['brief'],155) if data.get('brief') else 'A source file was attached. Review the original before accepting the plan.'
    deck=[('01 / Project',name,'The current stage is '+stage+'.','Project briefing for '+name+'. The current stage is '+stage+'.'),
          ('02 / Scope','What was requested',brief,brief),
          ('03 / Team','Assigned roles',', '.join(tasks[:6]) or 'No assignments yet.',f'The plan contains {len(tasks)} assignments. '+('The first roles are '+', '.join(tasks[:3])+'.' if tasks else '')),
          ('04 / Activity','Latest recorded event',last,last),
          ('05 / Review','Before release','Check the test results, security findings and deployment approval for the selected build.','Verify the test results, security findings and deployment approval. This briefing alone does not certify the release.')]
    dest.mkdir(parents=True,exist_ok=True)
    voice=PiperVoice.load('/opt/rulstudio-deploy/voice/en_US-ljspeech-medium.onnx')
    elapsed=0;vtt='WEBVTT\n\n';parts=[]
    with tempfile.TemporaryDirectory(dir=dest) as td:
        work=Path(td)
        for i,(tag,title,body,spoken) in enumerate(deck):
            wav=work/f'{i}.wav';pic=work/f'{i}.png';clip=work/f'{i}.mp4'
            with wave.open(str(wav),'wb') as stream:voice.synthesize_wav(spoken,stream)
            with wave.open(str(wav)) as w:dur=w.getnframes()/w.getframerate()+.75
            words=spoken.split();chunks=textwrap.wrap(spoken,72)
            for j,line in enumerate(chunks):
                a=elapsed+j*dur/len(chunks);b=elapsed+(j+1)*dur/len(chunks)
                vtt+=cap(a)+' --> '+cap(b)+'\n'+html.escape(line)+'\n\n'
            elapsed+=dur
            im=Image.new('RGB',(1280,720));draw=ImageDraw.Draw(im)
            for x in range(1280):
                ratio=(x/1280)**3
                draw.line((x,0,x,720),fill=(int(21+46*ratio),int(21+14*ratio),int(25+4*ratio)))
            draw.rounded_rectangle((70,65,1210,655),radius=30,outline='#5d4a41',width=2)
            draw.text((116,106),'RISEUP LABS   /   STUDIO',fill='#ff9c65',font=font(23,True))
            draw.text((1148,106),tag.upper(),anchor='ra',fill='#9de2c0',font=font(20,True))
            for n,line in enumerate(textwrap.wrap(title,27)[:3]):
                draw.text((112,195+61*n),line,fill='#fff6ef',font=font(51,True))
            for n,line in enumerate(textwrap.wrap(body,54)[:4]):
                draw.text((115,402+39*n),line,fill='#e3dad8',font=font(28))
            for n in range(5):
                x=117+n*207;draw.rounded_rectangle((x,601,x+184,608),radius=4,fill='#ff9158' if n<=i else '#544844')
            im.save(pic)
            run('-loop','1','-framerate','10','-i',pic,'-i',wav,'-af','apad=pad_dur=0.75','-t',dur,'-c:v','libx264','-threads','2','-tune','stillimage','-preset','veryfast','-pix_fmt','yuv420p','-c:a','aac','-b:a','96k',clip)
            parts.append("file '"+clip.name+"'")
        (work/'join.txt').write_text('\n'.join(parts)+'\n')
        (work/'briefing.vtt').write_text(vtt)
        run('-f','concat','-safe','1','-i',work/'join.txt','-i',work/'briefing.vtt','-map','0:v','-map','0:a','-map','1:s','-c','copy','-c:s','mov_text','-metadata:s:s:0','language=eng','-disposition:s:0','default','-movflags','+faststart',work/'briefing.mp4')
        for f in ['briefing.vtt','briefing.mp4']:(work/f).replace(dest/f)
if __name__=='__main__':make(strict_json(sys.stdin.buffer.read(4*1024*1024)),Path(sys.argv[1]))
