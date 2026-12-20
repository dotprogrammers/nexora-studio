"""Rebuild the public examples from the three fictional project records."""
import hashlib
import json
import sys
import tempfile
import zipfile
from pathlib import Path

from studio_capture import PUBLIC, ROOT, RUNS

sys.path.insert(0, str(ROOT/'delivery'))
import briefing
from render import export

# The staging amendment is recorded in AtlasWalk's supplied statement of work.
AMENDMENT = ('Add a staging deployment pipeline and a documented rollback rehearsal. '
             'Require a new owner decision before any promotion.')


def build(key, run):
    feedback = [AMENDMENT] if key == 'sow' else []
    description = run['summary'] + (' Revision request: '+AMENDMENT if feedback else '')
    data = dict(name=run['name'], stage=run['phase'], brief=description, tasks=run['tasks'],
                events=run['events'], feedback=feedback,
                usage=dict(duration_seconds=run['durationMs']/1000))
    # Briefings predate the worker's final "ready" receipt. The PDF history includes it.
    before_ready = dict(data, events=run['events'][:-1], brief=run['summary'])
    with tempfile.TemporaryDirectory() as temp:
        work=Path(temp)
        source=work/'project.json'
        source.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
        dest=work/'outputs'
        manifest=export(source,dest)
        briefing.make(before_ready,dest)
        for name in ('briefing.mp4','briefing.vtt'):
            b=(dest/name).read_bytes()
            manifest['artifacts'].append(dict(file=name,bytes=len(b),sha256=hashlib.sha256(b).hexdigest()))
        (dest/'manifest.json').write_text(json.dumps(manifest,indent=2,ensure_ascii=False)+'\n')
        target=PUBLIC/'runs'/(key+'.zip')
        staging=target.with_suffix('.zip.part')
        with zipfile.ZipFile(staging,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as archive:
            for file in sorted(dest.iterdir()):
                archive.write(file,file.name)
        with zipfile.ZipFile(staging) as archive:
            assert len(archive.namelist())==9 and archive.testzip() is None
        staging.replace(target)
    print(f'{key} · {run["name"]} · 9 files',flush=True)


if __name__=='__main__':
    for key,run in RUNS.items():
        build(key,run)
