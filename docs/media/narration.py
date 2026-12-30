"""Generate speech, chapter markers and captions from one script and one audio clock."""
import hashlib
import html
import json
import os
import re
import textwrap
import wave
from pathlib import Path

import numpy as np
from piper_tts import PiperVoice, SynthesisConfig

HERE = Path(__file__).resolve().parent
MODEL_HASH = '6f52a751e2349abe7a76735eb09dc1875298c77ea2342ffd2fef79ff81b87f22'
VOICE = Path(os.environ.get('NEXORA_VOICE','/opt/nexora-deploy/voice/en_US-ljspeech-medium.onnx'))
RATE = 22050
FPS = 25
FRAME = RATE // FPS


def clock(t):
    ms = round(1000*t)
    return f'{ms//3600000:02d}:{ms//60000%60:02d}:{ms//1000%60:02d}.{ms%1000:03d}'


def cues(line, start, end):
    # Split only long sentences. Keep short phrases intact, at most two rows per cue.
    words = line.split()
    groups = []
    while len(' '.join(words)) > 76:
        choices = [n for n in range(2,len(words)-1) if 20<=len(' '.join(words[:n]))<=72]
        cut = min(choices, key=lambda n: abs(len(' '.join(words[:n])) - 52)
                  - 18 * (words[n-1][-1] in ',.') - 9 * (words[n] in ('to','and','or','then','which')))
        groups.append(' '.join(words[:cut]))
        words = words[cut:]
    groups.append(' '.join(words))
    now = start
    for i, group in enumerate(groups):
        stop = end if i == len(groups)-1 else now+(end-start)*(len(group)+1)/len(line)
        width = 42
        if len(group)>width:
            for limit in range((len(group)+1)//2,43):
                if len(textwrap.wrap(group,limit))<=2:
                    width=limit
                    break
        yield f'{clock(now)} --> {clock(stop)}\n'+html.escape(textwrap.fill(group,width),quote=False)+'\n\n'
        now = stop


def say(voice, line):
    # Stress the middle syllable. Keep the written brand unchanged in captions.
    spoken = line.replace('Nexora', 'Nex-ora').replace('’',"'").replace('API','A P I').replace('CEO','C E O').replace('Dev Ops','Dev ops')
    config = SynthesisConfig(length_scale=1.00, noise_scale=.54, noise_w_scale=.52)
    chunks = list(voice.synthesize(spoken, syn_config=config))
    assert chunks and all(c.sample_rate==RATE for c in chunks)
    samples = np.concatenate([c.audio_float_array for c in chunks])
    audible = np.flatnonzero(np.abs(samples)>.004)
    if not len(audible):
        raise ValueError('Silent sentence')
    samples=samples[max(0,audible[0]-int(.075*RATE)):audible[-1]+int(.14*RATE)]
    ramp = np.linspace(0,1,int(.008*RATE))
    samples[:len(ramp)] *= ramp
    samples[-len(ramp):] *= ramp[::-1]
    return (np.clip(samples,-1,1)*30000).astype('<i2').tobytes()


def make_voice():
    if hashlib.sha256(VOICE.read_bytes()).hexdigest()!=MODEL_HASH:
        raise ValueError('Expected the verified en_US-ljspeech-medium voice from infra/media.sh')
    return PiperVoice.load(str(VOICE))


def cache_key(text, opening=b''):
    # Bump the voice profile when changing synthesis settings or pronunciation.
    profile = ['en_US-ljspeech-medium-v1', MODEL_HASH, RATE, FPS, hashlib.sha256(opening).hexdigest()]
    return hashlib.sha256(json.dumps([profile,text]).encode()).hexdigest()


def render_audio(voice, folder, key, text, opening=b''):
    """One independent clip per chapter, aligned to an integer number of video frames."""
    folder.mkdir(parents=True,exist_ok=True)
    filename = folder/(key+'.wav')
    script = folder/(key+'.json')
    signature=cache_key(text,opening)
    if script.is_file() and filename.is_file():
        prev = json.loads(script.read_text())
        if prev['signature']==signature:
            return prev
    lines = text if isinstance(text,list) else re.split(r'(?<=[.!?])\s+',text)
    pcm = bytearray()
    timings=[]
    for i,line in enumerate(lines):
        pcm.extend(b'\0\0'*int(RATE*(.24 if i==0 else .16)))
        start = len(pcm)/2/RATE
        pcm.extend(opening if i==0 and opening else say(voice,line))
        timings.append([line,start,len(pcm)/2/RATE])
    pcm.extend(b'\0\0'*int(RATE*.34))
    pcm.extend(b'\0\0'*(-(len(pcm)//2)%FRAME))
    frames=len(pcm)//2//FRAME
    with wave.open(str(filename),'wb') as f:
        f.setparams((1,2,RATE,0,'NONE','not compressed'))
        f.writeframes(pcm)
    record = dict(frames=frames,lines=timings,signature=signature)
    script.write_text(json.dumps(record,indent=2,ensure_ascii=False)+'\n')
    return record


def subtitles(records):
    offset=0
    out=['WEBVTT\n\n']
    for record in records:
        for line, start, end in record['lines']:
            out.extend(cues(line, offset+start, offset+end))
        offset+=record['frames']/FPS
    return ''.join(out)


def scripts():
    return json.loads((HERE/'walkthrough.json').read_text()), json.loads((HERE/'replays.json').read_text())


def narrate(folder):
    scenes,replays=scripts()
    voice=make_voice()
    greeting = b''
    phrase = 'Welcome to Nexora Studio.'
    for name,_,_,text in scenes + [(key,None,None,lines) for key,lines in replays.items()]:
        same_opening = isinstance(text,list) and text[0]==phrase
        record=render_audio(voice,folder,name,text,greeting if same_opening else b'')
        if name=='office' and record['lines'][0][0]==phrase:
            # Use the identical take of the welcome in every replay that opens this way.
            _, start, end = record['lines'][0]
            with wave.open(str(folder/'office.wav')) as source:
                source.setpos(round(start*RATE))
                greeting = source.readframes(round((end-start)*RATE))
        print(name,record['frames']/FPS,'s',flush=True)


if __name__=='__main__':
    import sys
    narrate(Path(sys.argv[1]))
