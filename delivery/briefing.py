"""Render a private, narrated project briefing on the local Linux worker."""
import sys,os,subprocess,tempfile,textwrap,wave,html,shutil,re
from pathlib import Path
os.environ['OMP_NUM_THREADS']='1'
os.environ['OPENBLAS_NUM_THREADS']='1'
if hasattr(os,'sched_setaffinity'):
    os.sched_setaffinity(0, sorted(os.sched_getaffinity(0))[:2])
import onnxruntime
onnxruntime.disable_telemetry_events()
from piper_tts import PiperVoice, SynthesisConfig
from PIL import Image, ImageDraw, ImageFont
import reportlab
from render import Cleaner,build_model,strict_json
root=Path(reportlab.__file__).parent/'fonts'
def font(n,bold=False):return ImageFont.truetype(str(root/('VeraBd.ttf' if bold else 'Vera.ttf')),n)
def cap(t):
    ms=round(t*1000)
    return f'{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02}.{ms%1000:03}'
def short(text,n):return textwrap.shorten(' '.join(text.split()),width=n,placeholder='…') or 'No summary available'
def run(*args):
    subprocess.run([shutil.which('ffmpeg') or '/usr/bin/ffmpeg','-loglevel','error','-nostdin','-y',*map(str,args)],check=True,timeout=75)
def slide(index,tag,title,body):
    # Keep critical text above the player's caption and control area.
    im = Image.new('RGB',(1280,720),'#050816')
    draw = ImageDraw.Draw(im)
    for x in range(1280):
        ratio=(x/1280)**2
        draw.line((x,0,x,720), fill=(5+int(19*ratio),8+int(12*ratio),22+int(36*ratio)))
    draw.rounded_rectangle((60,46,1220,635),radius=26,outline='#39375a',width=2)
    logo=Path(__file__).resolve().parents[1]/'web/public/logo.png'
    left=110
    if logo.is_file():
        with Image.open(logo) as icon:
            mark=icon.convert('RGBA').resize((68,68),Image.Resampling.LANCZOS)
            im.paste(mark,(98,67),mark)
        left=178
    draw.text((left,85),'Nexora Studio',fill='#f6f5ff',font=font(25,True))
    draw.text((1168,91),tag.upper(),anchor='ra',fill='#67e8f9',font=font(19,True))
    draw.line((110,148,1170,148),fill='#39375a',width=2)
    def lines(text,face):
        # Wrap by rendered width, including long unbroken strings.
        result=[]
        line=''
        for word in text.split():
            candidate=(line+' '+word).strip()
            if draw.textlength(candidate,font=face)<=1040:
                line=candidate
                continue
            if line:
                result.append(line)
            line=''
            for char in word:
                if draw.textlength(line+char,font=face)>1040:
                    result.append(line)
                    line=''
                line+=char
        return result+[line]
    face=font(48,True)
    for n,line in enumerate(lines(title,face)[:3]):
        draw.text((109,183+n*59),line,fill='#ffffff',font=face)
    face=font(27)
    for n,line in enumerate(lines(body,face)[:4]):
        draw.text((111,383+n*38),line,fill='#d5dcf7',font=face)
    for n,color in enumerate(['#a78bfa','#8b5cf6','#ec4899','#22d3ee','#67e8f9']):
        x=111+n*215
        draw.rounded_rectangle((x,581,x+197,588),radius=4,fill=color if n<=index else '#343756')
    return im


def narrate_slide(voice, text, wav, offset):
    """Measure each spoken sentence. Base both the video and its captions on the WAV."""
    rate = voice.config.sample_rate
    pcm = bytearray(b'\0\0'*round(.15*rate))
    cues = []
    config = SynthesisConfig(noise_scale=.54,noise_w_scale=.52)
    for line in re.split(r'(?<=[.!?])\s+', text.strip()):
        speech = (line.replace('Nexora Studio','Nex-ora Studio').replace('ShelfRelay','Shelf Relay')
                  .replace('AtlasWalk','Atlas Walk').replace('UI/UX','U I and U X'))
        start = len(pcm) // 2
        for chunk in voice.synthesize(speech, syn_config=config):
            pcm.extend(chunk.audio_int16_bytes)
        stop = len(pcm) // 2
        if stop == start:
            continue
        groups = textwrap.wrap(line, 70)
        cursor = start
        for j, group in enumerate(groups):
            until = stop if j == len(groups)-1 else cursor + round((stop-start)*(len(group)+1)/len(line))
            cues.append(cap(offset+cursor/rate)+' --> '+cap(offset+until/rate)+'\n'+
                        html.escape(textwrap.fill(group, 40), quote=False)+'\n\n')
            cursor = until
        pcm.extend(b'\0\0'*round(.16*rate))
    if not cues:
        raise ValueError('No speech for slide')
    with wave.open(str(wav),'wb') as stream:
        stream.setparams((1,2,rate,0,'NONE','not compressed'))
        stream.writeframes(pcm)
    duration = (int(len(pcm)/(2*rate)*10)+6)/10
    return duration, ''.join(cues)


def make(data,dest):
    m=build_model(data,Cleaner())
    name=short(m['name'],62);stage=m['stage'].replace('_',' ')
    tasks=[short(t[1],44) for t in m['tasks']]
    last=short(m['events'][-1][2],148) if m['events'] else 'There are no recorded events yet.'
    brief=short(m['brief'],155) if data.get('brief') else 'A source file was attached. Review the original before accepting the plan.'
    deck=[('01 / Project',name,'The current stage is '+stage+'.','Welcome to Nexora Studio. Here is the briefing for '+name+'. The current stage is '+stage+'.'),
          ('02 / Scope','What was requested',brief,brief),
          ('03 / Team','Assigned roles',', '.join(tasks[:6]) or 'No assignments yet.',f'The plan contains {len(tasks)} assignments. '+('The first roles are '+', '.join(tasks[:3])+'.' if tasks else '')),
          ('04 / Activity','Latest recorded event',last,last),
          ('05 / Review','Before release','Check the test results, security findings and deployment approval for the selected build.','Verify the test results, security findings and deployment approval. This briefing alone does not certify the release.')]
    dest.mkdir(parents=True,exist_ok=True)
    voice=PiperVoice.load(os.environ.get('NEXORA_VOICE','/opt/nexora-deploy/voice/en_US-ljspeech-medium.onnx'))
    elapsed=0;vtt='WEBVTT\n\n';parts=[]
    with tempfile.TemporaryDirectory(dir=dest) as td:
        work=Path(td)
        for i,(tag,title,body,spoken) in enumerate(deck):
            wav=work/f'{i}.wav';pic=work/f'{i}.png';clip=work/f'{i}.mp4'
            dur, cues = narrate_slide(voice, spoken, wav, elapsed)
            vtt += cues
            elapsed+=dur
            im=slide(i,tag,title,body)
            im.save(pic)
            run('-loop','1','-framerate','10','-i',pic,'-i',wav,'-af','adelay=150,apad=pad_dur=1','-t',dur,'-c:v','libx264','-threads','2','-tune','stillimage','-preset','veryfast','-pix_fmt','yuv420p','-c:a','aac','-b:a','96k',clip)
            parts.append("file '"+clip.name+"'")
        (work/'join.txt').write_text('\n'.join(parts)+'\n')
        (work/'briefing.vtt').write_text(vtt)
        run('-f','concat','-safe','1','-i',work/'join.txt','-i',work/'briefing.vtt','-map','0:v','-map','0:a','-map','1:s','-c','copy','-c:s','mov_text','-metadata:s:a:0','language=eng','-metadata:s:s:0','language=eng','-disposition:s:0','default','-metadata','artist=Nexora Studio','-metadata','title=Nexora Studio | Project briefing','-movflags','+faststart',work/'briefing.mp4')
        for f in ['briefing.vtt','briefing.mp4']:(work/f).replace(dest/f)
if __name__=='__main__':make(strict_json(sys.stdin.buffer.read(4*1024*1024)),Path(sys.argv[1]))
