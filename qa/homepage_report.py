"""Create a portable report from passing homepage and desktop Safari checks."""
import argparse
from pathlib import Path
import base64
from html import escape
import json

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('matrix',type=Path)
parser.add_argument('safari',type=Path)
parser.add_argument('destination',type=Path)
args = parser.parse_args()
data = json.loads((args.matrix/'result.json').read_text())
native = json.loads(args.safari.read_text())
assert data['source']=='loopback' and all(data[key] for key in ('release_candidate','passed','finished','complete_matrix'))
assert native['desktopSafari'] and native['passed'] and all(native['checks'].values())
assert len(data['cases'])==24
total=sum(len(c['checks']) for c in data['cases'])
routes={'home':'Homepage','office':'Office shortcut','demo':'Demo sign-in and workspace'}
cards=[]
for engine in ['chrome','webkit']:
    rows=[]
    for route,title in routes.items():
        cases=sorted((c for c in data['cases'] if c['route']==route and c['browser']==engine),key=lambda c:c['width'])
        assert [c['width'] for c in cases]==[320,390,768,1440]
        for case in cases:
            assert not case['errors'] and case['checks']
        cells=''.join('<td><span>✓ '+str(len(c['checks']))+'</span></td>' for c in cases)
        rows.append('<tr><th scope="row">'+title+'</th>'+cells+'</tr>')
    cards.append('<article><h2>'+('Chrome' if engine=='chrome' else 'WebKit')+'</h2><table><thead><tr><th>Checks passed</th><th>320</th><th>390</th><th>768</th><th>1440</th></tr></thead><tbody>'+''.join(rows)+'</tbody></table></article>')
def photo(name):
    return 'data:image/png;base64,'+base64.b64encode((args.matrix/name).read_bytes()).decode()
page="""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Studio · Office and demo checks</title><style>
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 85% 0,#452616,transparent 42rem),#141316;color:#f8f2ea;font:16px/1.55 system-ui,sans-serif}main{margin:auto;width:min(1120px,92%);padding-block:36px 70px}nav,.stats,.results{display:flex;flex-wrap:wrap;gap:14px;align-items:center}nav{justify-content:space-between}a{color:#ffb686;font-weight:650;text-underline-offset:5px}nav strong{color:#ff9d62;letter-spacing:.12em;font-size:13px}h1{font-size:clamp(38px,6vw,76px);letter-spacing:-.061em;line-height:1.03;margin:52px 0 20px}h2{font-size:clamp(21px,3vw,29px);line-height:1.16;letter-spacing:-.036em;margin:0 0 1em}p,li{max-width:80ch;color:#d2ced1}figure{margin:24px 0}figure img{width:100%;display:block;border-radius:20px;border:1px solid #fff2}figcaption{font-size:14px;color:#beb9b4;margin:10px 0 24px}.stats{display:grid;grid-template-columns:repeat(4,1fr);margin:28px 0}.stats div,article{padding:clamp(14px,2.2vw,26px);background:#201f24;border:1px solid #ffffff19;border-radius:18px}.stats b{display:block;color:#ff995a;font-size:clamp(28px,3.7vw,46px);letter-spacing:-.045em;line-height:1.2}.stats div:nth-child(2) b,span{color:#8ee5c0}.stats div:nth-child(3) b{color:#ffd783}.stats div:nth-child(4) b{color:#c1afff}article{flex:1 1 465px;min-width:0;align-self:stretch}table{width:100%;text-align:left;border-collapse:collapse;font-size:14px}th,td{border-bottom:1px solid #fff2;padding:12px 4px}td,thead th:not(:first-child){text-align:right;white-space:nowrap}tbody th{font-weight:500;width:41%}.notes{margin-top:16px}li{margin:8px 0}footer{margin:28px 0;display:flex;flex-wrap:wrap;gap:20px}summary{cursor:pointer;font-weight:650;min-height:44px;color:#ffbd91}details{margin-top:18px}ul{padding-left:22px}
@media(max-width:620px){.stats{grid-template-columns:1fr 1fr;gap:9px}.stats div{font-size:14px}th,td{font-size:12px;padding:10px 2px}tbody th{width:auto}main{padding-top:20px}h1{margin-top:28px}}
</style></head><body><main><nav><strong>NEXORA &nbsp; / &nbsp; STUDIO</strong><a href="https://studio.cuteadmoa.site/">Open the office ↗</a></nav>
<h1>Office and demo checks</h1><p>15 December 2026 · Local production build. Both office addresses open one detailed floor. Public examples run inside the browser. Private workspaces still require an invitation.</p>
<div class="stats"><div><b>29</b>People on the floor</div><div><b>24 / 24</b>Browser cases passed</div><div><b>"""+format(total,',')+"""</b>Checks across cases</div><div><b>4</b>Viewport widths</div></div>
<figure><img alt="Detailed 3D department floor with numbered workstations and camera controls" src=\""""+photo('chrome-1440-home-overview.png')+"""\"><figcaption>Chrome at 1440 pixels. The sample shows 29 seats, seven departments and a separate count for active work.</figcaption></figure>
<div class="results">"""+''.join(cards)+"""</div>
<article class="notes"><h2>What the tests covered</h2>
<ul><li>Both <b>/</b> and <b>/office</b> showed 29 distinct employees and seven departments. Tests checked the rendered scene, active badge count, zoom, rotation, reset and walkthrough stops.</li>
<li>The roster supported keyboard selection, search, department filters, page sizes and navigation.</li>
<li>Each demo journey checked both roles, projects, profile edits, reset, sign-out, administrator restrictions, member lists and reports. The tests rejected private requests, uploads and cross-origin activity.</li>
<li>Each table cell counts the checks for that width in pixels. Narrow screens used reduced motion. The figures include repeated checks across screen sizes.</li></ul>
<h2>Desktop Safari """+escape(native['desktopSafari'])+"""</h2><p>The installed Mac browser ran the same demo build inside frames at all four widths. The checks covered dropdown sizing, selection changes, report pages, connectors and audit filters. Physical iPhone and iPad testing, OS picker appearance and touch ergonomics remain open.</p>
<details><summary>See Safari checks</summary><ul>"""+''.join('<li>'+escape(k)+'</li>' for k in native['checks'] if k!='complete')+"""</ul></details>
<details><summary>How to repeat the demo</summary><p>Choose Demo user and create a fictional project with a short text brief. Hold the scope, resume it and approve. Submit feedback to reopen review. Exit and choose Demo admin. In Project activity, select a stage and export the matching rows. Reload to discard temporary edits.</p></details></article>
<footer><a href="https://studio.cuteadmoa.site/demo/login">Try a sample account ↗</a><a href="https://studio.cuteadmoa.site/progress">Live checklist ↗</a><a href="https://studio.cuteadmoa.site/#tour">Watch the tour ↗</a></footer></main></body></html>"""
args.destination.write_text(page)
