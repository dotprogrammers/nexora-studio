"""Audit the actual tour, replays, source documents and nested delivery packages."""
import argparse
import hashlib
import html
import io
import json
import re
import subprocess
import tempfile
import zipfile
from pathlib import Path

from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
BRAND = 'Nexora Studio'
# Include spelling variants heard in speech, as well as the previous host name.
STALE = re.compile(r'\brise[\W_]*(?:up[\W_]*)?labs?|\brul(?:test\d*|[\W_]*studio)\b', re.I)
KEYS = ('sop', 'sow', 'prd')
REVIEW = ROOT/'docs/media/reviewed-media.json'


def normalized(text):
    return ' '.join(html.unescape(text).split())


def audit_text(label, data, brand=False):
    text = normalized(data)
    if STALE.search(text):
        raise ValueError(f'Previous supplier identity in {label}')
    if brand and BRAND.casefold() not in text.casefold():
        raise ValueError(f'Missing {BRAND} in {label}')


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read_subtitles(raw):
    entries = re.findall(r'(?m)^((?:\d\d:)?\d\d:\d\d\.\d{3}) --> ((?:\d\d:)?\d\d:\d\d\.\d{3})[^\n]*\n(.*?)(?:\n\n|\Z)',
                         raw.replace('\r','').strip(), re.S)
    def seconds(stamp):
        h, m, s = map(float,('00:'+stamp).split(':')[-3:])
        return h*3600 + m*60 + s
    return [(seconds(start),seconds(end),normalized(body)) for start,end,body in entries]


def inspect_movie(path, captions, script=None, chapters=None, decode=False):
    audit_text(path.name+' captions', captions, brand=True)
    cues = read_subtitles(captions)
    assert cues and BRAND in cues[0][2] and cues[0][0] < .7, (path.name,cues[:1])
    assert all(0 <= t < end and bool(body) for t,end,body in cues)
    assert all(a[1] <= b[0] for a,b in zip(cues,cues[1:]))
    if script:
        assert normalized(' '.join(c[2] for c in cues)) == normalized(script), path
    probe = subprocess.run(['ffprobe','-v','error','-show_chapters','-show_format','-show_streams',
                            '-of','json',path], capture_output=True, check=True, text=True)
    assert not probe.stderr, (path,probe.stderr)
    data = json.loads(probe.stdout)
    tags = data['format']['tags']
    audit_text(str(path), json.dumps(data))
    assert tags.get('artist') == BRAND and tags['title'].startswith(BRAND+' | '), path
    media = {s['codec_type']:s for s in data['streams']}
    for kind, codec in [('video','h264'),('audio','aac'),('subtitle','mov_text')]:
        assert media[kind]['codec_name'] == codec, (path,kind)
    duration = float(media['video']['duration'])
    assert abs(duration-float(media['audio']['duration'])) < .16
    assert duration-1.8 < cues[-1][1] <= duration+.06, (path,duration,cues[-1])
    raw = subprocess.check_output(['ffmpeg','-v','error','-i',path,'-map','0:s:0','-f','webvtt','-']).decode()
    embedded = read_subtitles(raw)
    assert [x[2] for x in cues] == [x[2] for x in embedded], (path,len(cues),len(embedded))
    assert all(abs(a[j]-b[j]) < .15 for a,b in zip(cues,embedded) for j in (0,1)), path
    if chapters:
        saved = data['chapters']
        assert len(saved)==len(chapters)==28
        for mp4, page in zip(saved,chapters):
            assert mp4['tags']['title']==page['title']
            assert all(abs(float(mp4[k+'_time'])-page[k])<.01 for k in ('start','end'))
            assert any(page['start']<=start<page['end'] for start,_,_ in cues), page['id']
        assert abs(duration-chapters[-1]['end'])<.05
    if decode:
        subprocess.run(['ffmpeg','-nostdin','-v','error','-xerror','-i',path,'-map','0:v:0','-map','0:a:0',
                        '-f','null','-'],check=True)
    print(f'  {path.name} · {duration:.2f}s · {len(cues)} cues · {len(data["chapters"])} chapter markers',flush=True)


def audit_source(path):
    if path.suffix=='.pdf':
        reader = PdfReader(path)
        text = str(reader.metadata)+'\n'+'\n'.join(page.extract_text() for page in reader.pages)
    elif path.suffix=='.docx':
        with zipfile.ZipFile(path) as doc:
            text = ' '.join(doc.read(name).decode() for name in doc.namelist() if name.endswith(('.xml','.rels')))
    else:
        text = path.read_text()
    audit_text(path.name, text, brand=True)


def audit_archive(path, reviewed, decode):
    with zipfile.ZipFile(path) as archive:
        assert archive.testzip() is None and len(archive.namelist())==9
        manifest = json.loads(archive.read('manifest.json'))
        files = {item['file']:item for item in manifest['artifacts']}
        assert sorted(files) == sorted(set(archive.namelist())-{'manifest.json'})
        for name,item in files.items():
            raw = archive.read(name)
            assert item['bytes']==len(raw) and item['sha256']==digest(raw), (path,name)
            if name.endswith('.pdf'):
                reader = PdfReader(io.BytesIO(raw))
                text = str(reader.metadata)+'\n'+'\n'.join(p.extract_text() for p in reader.pages)
                audit_text(str(path)+'/'+name,text,brand=True)
            elif name.endswith(('.html','.vtt')):
                audit_text(str(path)+'/'+name,raw.decode(),brand=True)
        audit_text(path.name+' manifest', json.dumps(manifest))
        with tempfile.TemporaryDirectory() as tmp:
            movie = Path(tmp)/'briefing.mp4'
            movie.write_bytes(archive.read('briefing.mp4'))
            inspect_movie(movie,archive.read('briefing.vtt').decode(),decode=decode)
            reviewed[f'runs/{path.name}/briefing.mp4'] = digest(movie.read_bytes())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--dist', action='store_true', help='Check the complete production build instead of public sources.')
    parser.add_argument('--decode',action='store_true',help='Also decode every audio and video stream.')
    parser.add_argument('--record-review',action='store_true',help='Record fingerprints after independent visual and spoken review.')
    args = parser.parse_args()
    public = ROOT/'web'/('dist' if args.dist else 'public')
    assert (public/'studio-tour.mp4').is_file()
    for path in sorted(public.rglob('*')):
        if path.is_file() and path.suffix in ('.html','.js','.css','.json','.svg','.md','.vtt','.txt'):
            audit_text(path.relative_to(public), path.read_text())
    reviewed = {}
    scenes = json.loads((ROOT/'docs/media/walkthrough.json').read_text())
    scripts = json.loads((ROOT/'docs/media/replays.json').read_text())
    chapters = json.loads((ROOT/'web/src/tour-chapters.json').read_text())
    assert [(c['id'],c['title']) for c in chapters]==[(r[0],r[2]) for r in scenes]
    assert chapters[0]['start']==0 and all(a['end']==b['start'] for a,b in zip(chapters,chapters[1:]))
    for key in ['studio-tour',*KEYS]:
        print(key,flush=True)
        base = public if key=='studio-tour' else public/'runs'
        movie = base/(key+'.mp4')
        poster = base/('tour-cover.jpg' if key=='studio-tour' else key+'.jpg')
        captions = (base/(key+'.vtt')).read_text()
        if key=='studio-tour':
            inspect_movie(movie,captions,' '.join(row[3] for row in scenes),chapters,args.decode)
        else:
            inspect_movie(movie,captions,' '.join(scripts[key]),decode=args.decode)
            audit_archive(base/(key+'.zip'),reviewed,args.decode)
        for file in (movie,poster):
            reviewed[file.relative_to(public).as_posix()] = digest(file.read_bytes())
    for source in (public/'runs/sources').iterdir():
        if source.suffix in ('.pdf','.docx','.md'):
            audit_source(source)
    if args.record_review:
        REVIEW.write_text(json.dumps(reviewed,indent=2,sort_keys=True)+'\n')
    elif not REVIEW.exists() or json.loads(REVIEW.read_text())!=reviewed:
        raise ValueError('Media changed. Inspect the pictures and speech before accepting a new review.')
    print('PASS · Tour, three replays, three bundled videos, posters, sources and all archive manifests')


if __name__=='__main__':
    main()
