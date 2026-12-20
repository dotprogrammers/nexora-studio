"""Build a single, offline evidence page from a passing public office run."""
from pathlib import Path
import base64
import json
import sys
from html import escape
from datetime import datetime, timezone

src = Path(sys.argv[1])
target = Path(sys.argv[2])
data = json.loads((src/'result.json').read_text())
if data['errors'] or len(data['checks']) != 24 or data['origin'] != 'https://studio.cuteadmoa.site':
    raise SystemExit('A complete, passing production run is required.')
created = datetime.fromtimestamp((src/'result.json').stat().st_mtime, timezone.utc).strftime('%d %b %Y · %H:%M UTC')

def evidence(file, label):
    content = base64.b64encode((src/(file+'.jpg')).read_bytes()).decode()
    return f'<figure><img alt="{escape(label)}" src="data:image/jpeg;base64,{content}"><figcaption>{escape(label)}</figcaption></figure>'

def checks(start, stop):
    return ''.join('<li>'+escape(s)+'</li>' for s in data['checks'][start:stop])

target.write_text("""<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Team floor | Nexora Studio</title>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:1260px;background:radial-gradient(circle at 84% 0,#2b1754,transparent 34%),#050816;color:#f4f6ff;font:16px/1.5 system-ui;padding:30px 5% 60px}
header,nav{display:flex;gap:16px;align-items:center;justify-content:space-between;flex-wrap:wrap}
header{padding-bottom:20px;border-bottom:1px solid #ffffff26}small,figcaption{color:#bac4db;font-size:14px}
a,em{color:#c4b5fd;font-style:normal;text-underline-offset:4px}h1{letter-spacing:-.06em;font:650 clamp(38px,6vw,74px)/1.04 system-ui;letter-spacing:-.055em;margin:46px 0 12px}
h2{font-size:clamp(22px,3vw,34px);letter-spacing:-.04em;line-height:1.12}p{color:#c9c8d0;max-width:76ch}
.grid,.figures{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin:26px 0}
.grid>div,details,aside{padding:19px;border:1px solid #ffffff23;border-radius:16px;background:#ffffff05}
.grid b{display:block;color:#7ce1b8;font-size:clamp(30px,4vw,48px);letter-spacing:-.04em}
.grid>div:nth-child(2) b{color:#67e8f9}.grid>div:nth-child(3) b{color:#c3aeff}
figure{margin:0}img{border-radius:14px;display:block;width:100%;height:auto}figcaption{margin:8px 1px}
.figures{grid-template-columns:2.42fr 1fr;align-items:start}.figures figure+figure{margin-top:18px}
details{margin:9px 0}summary{cursor:pointer;font-weight:650}ul{list-style:none;padding:0}
li{padding:9px 0 9px 27px;border-top:1px solid #ffffff15;position:relative;font-size:15px;color:#dad9de}
li:before{content:'✓';color:#8beabb;position:absolute;left:1px;font-weight:700}
aside{border-left:4px solid #c4b5fd;margin:26px 0}aside p{margin:6px 0}
@media(max-width:660px){.grid,.figures{gap:8px}.figures{grid-template-columns:1fr}.figures>figure{width:min(100%,390px);margin:auto}.grid>div{padding:10px;font-size:12px}.grid b{font-size:24px}}
@media print{body{background:white;color:#111}p,figcaption,li,small{color:#333}figure,details,aside{break-inside:avoid}}
</style><header><b>NEXORA STUDIO</b><small>"""+created+"""</small></header>
<h1>Team floor <em>verification</em></h1>
<p>Chrome checked the public simulation on the production site. Select a station to inspect its task, follow the arrow to the receiving team, or step through a correction one handoff at a time.</p>
<nav><a href="https://studio.cuteadmoa.site/office">Open the 3D team floor ↗</a><a href="https://studio.cuteadmoa.site/project-runs">Project replays ↗</a><a href="https://studio.cuteadmoa.site/#tour">Captioned tour ↗</a></nav>
<div class="grid"><div><b>24 / 24</b>Checks passed</div><div><b>6</b>Screen widths</div><div><b>7</b>Work states</div></div>
"""+evidence('desktop','Four people at desks and one walking Connector match the five active agents.')+"""
<h2>Follow a change request</h2>
<p>Quality returns a test build to Engineering. The arrow reverses, the work appears in the handoff log and the corrected build goes back for retesting. The public example uses sample data.</p>
<div class="figures"><div>"""+evidence('revision','The Quality review returns work to Engineering.')+evidence('detail','Desk view isolates one workstation and its current task.')+"""</div>"""+evidence('width-390','The same simulation at a 390-pixel viewport.')+"""</div>
<h2>Browser checklist</h2>
<details open><summary>Interaction and workflow · 11 passed</summary><ul>"""+checks(0,11)+"""</ul></details>
<details open><summary>Responsive layout · 6 passed</summary><ul>"""+checks(11,17)+"""</ul></details>
<details open><summary>Motion and runtime · 7 passed</summary><ul>"""+checks(17,24)+"""</ul></details>
<aside><strong>What the tests cover</strong><p>These are browser viewport tests. In a separate invite-only test on the VPS, the count changed from zero to one during a real narrated briefing and returned to zero when the video and captions were ready. Local tests used synthetic records for 0, 1, 3 and 23 concurrent agents. No provider inference or physical-device performance was tested.</p></aside>
</html>""", encoding='utf-8')
