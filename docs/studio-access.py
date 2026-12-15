"""Generate the offline Studio owner guide. It links to a protected file without reading it."""
from pathlib import Path
from html import escape
import os, json, sys
from urllib.parse import urlsplit

root=Path(__file__).resolve().parents[1]
output=Path(sys.argv[1]).expanduser().resolve()
base='https://studio.rultest5.com'
repo='https://github.com/Riseuplabs-Mission-Control/riseuplabs-studio'
credential=Path.home()/'.config/riseuplabs/studio-admin.txt'
if not credential.is_file() or credential.stat().st_mode & 0o077 or credential.stat().st_uid != os.getuid():
    raise SystemExit('Owner-only credential file required to generate a local guide')
if output.is_relative_to(root):
    raise SystemExit('Save the local owner guide outside the repository')
sections=[
 ('Start here','office',[
 ('All departments','/','Select a person, zoom in, filter active seats or expand the handoff history. The public workshop project is a simulation.'),
 ('Office shortcut','/office','Opens the same 29-person floor as the homepage. Use Roster to filter the seven departments.'),
 ('Agent directory','/#team','Filter by skill or group, open a role, then review its instructions, sources and handoff. Export the filtered list as CSV.'),
 ('Narrated walkthrough','/#tour','Choose a chapter, turn captions on or off and use Previous or Next. The account and project in this recording are fictional.'),
 ('Walkthrough video','/studio-tour.mp4','Screen recording with neural voice and chapter markers.'),
 ('English captions','/studio-tour.vtt','Save this file with the MP4 for a compatible player.')]),
 ('Try sample data','demo',[
 ('Quick sign-in','/demo/login','Choose Demo user or Demo admin. The buttons and public test credentials work entirely in your browser. Do not enter private data.'),
 ('Sample projects','/demo/app','Try a text brief, approval, feedback, filters and CSV export. Reloading discards changes.'),
 ('Sample profile','/demo/profile','Try a display name and provider preference. Reset demo restores the original examples.'),
 ('Simulated admin','/demo/admin','Use Demo admin to explore fictional members, reports, connector policies and audit history. Exit demo clears the role in this tab.')]),
 ('Private workspace','account',[
 ('Member sign-in','/login','An administrator must create the account first. Studio uses the invitation email and local password.'),
 ('Projects','/app','Choose New project, add a file or brief and review the plan. A scope approval permits a limited review when an eligible model is available. It does not authorize a release.'),
 ('Profile and password','/profile','Edit name, title, provider or model. Expand Change password to replace the initial password. A preference alone cannot unlock a provider.'),
 ('Administrator sign-in','/admin','Use the protected administrator record on this computer. A regular member cannot access administrator controls.')]),
 ('Administrator menus','control',[
 ('Homepage','/admin#site','Edit branding, full office text, motion and visible sections. Save and verify the public page.'),
 ('Cindy review','/admin#cindy','Check provider readiness or pause assignment reviews. The server keeps its own Google-authorized Cindy session. No verified inference route has completed acceptance.'),
 ('API and connector policies','/admin#integrations','Choose one of ten integrations. Set a policy, scope and write-only account label or secret. These controls cannot execute external actions. Clearing removes the stored label and secret.'),
 ('Audit log','/admin#audit','Review recent changes. Audit records omit secret values. Reload the current revision if another administrator saved first.'),
 ('Invite a member','/admin#invite','Create an invited account. Deliver the initial details privately. Studio does not send an automatic invitation email.'),
 ('Project settings','/admin#settings','Manage intake, upload size and selectable provider models. Review imported JSON before saving.'),
 ('Members','/admin#members','Search, filter, page through or export the member list. Suspend access when appropriate.'),
 ('Project activity','/admin#reports','Review status, time, providers and measured usage. Export matching rows. Missing AI usage is not a zero-token receipt.')]),
 ('Engineering and verification','engineering',[
 ('Engineering verification','/engineering-verification.html','Compare Linux and macOS template checks, project approval evidence and test gaps.'),
 ('Offline service editor','/service-lab.html','Save the self-contained HTML file and open it locally to edit the sample without a network connection.'),
 ('Service architecture lab','/engineering','Edit a public six-service example, inspect build order and export the JSON locally. Use the Projects menu after sign-in to attach a design and request starter code.'),
 ('Fieldwork blueprint','/examples/fieldwork-blueprint.json','Reimport this synthetic example in the service builder. It contains six services for seven targets.'),
 ('Technology reference','/engineering-catalog.json','Planning checks for 77 stacks and 28 targets. Runtime coverage is tracked separately.'),
 ('Animated architecture','/architecture','Follow five gates, role handoffs, lifecycle coverage and six examples of proposed connector operations.'),
 ('Original planning atlas','/planning-atlas.html','Historical design reference with the initial technology and skill estimates. Use the current architecture and progress report for implementation status.'),
 ('Pipeline overview','/architecture.html','Review responsibilities and the published workflow.'),
 ('Progress and remaining work','/progress','Filter verified, partial, planned and blocked work. Refreshes from the published checklist.'),
 ('Checklist data','/progress.json','Published machine-readable status.'),
 ('Production checks','/verification/','Earlier production acceptance evidence. See Progress for scope changes since those tests.'),
 ('Office tests','/office-checks.html','Current homepage, simulated role and responsive control checks.'),
 ('Browser tests','/verification/responsive.html','Browser, navigation and narrow layout evidence. Native and physical device acceptance remains separate.'),
 ('Swagger API','/swagger.html','Browse the request and response contracts. Writes require a private session and CSRF protection.'),
 ('OpenAPI JSON','/api/openapi.json','Use this file when integrating clients. Never include credentials in client bundles.'),
 ('Health','/api/health','Application and database availability only.'),
 ('Public settings','/api/site','Public branding and visibility values. No stored integration secrets are returned.'),
 ('Private GitHub repository',repo,'Organization access is required. The main branch holds Studio checkpoints.'),
 ('Checkpoint history',repo+'/commits/main/','Review changes and versions on the private repository.')]),
 ('Files for offline use','files',[
 ('Department office','/full-office.html','Save and open in a WebGL-capable browser. Includes the complete public roster and sample handoffs.'),
 ('Offline office shortcut','/office-demo.html','Another copy of the full department simulation for existing bookmarks.'),
 ('Architecture','/studio-flow.html','Interactive flowchart, agent assignments and role instructions.'),
 ('Requirements review','/requirements-review.html','Download a self-contained copy of the current checklist.')]),
 ('Recorded project tests','tests',[
 ('All project replays','/project-runs','Synthetic SOP, SOW and PRD inputs. The recordings verify planning, project handling and briefing generation. They do not demonstrate a completed client application.')
 ])]
for key,name,filename in [('sop','ShelfRelay','ShelfRelay-SOP.pdf'),('sow','AtlasWalk','AtlasWalk-SOW.docx'),('prd','Canopy Log','Canopy-Log-PRD.md')]:
    sections[-1][2].extend([(name+' replay','/project-runs?case='+key,'Replay the recorded project activity.'),(name+' original '+key.upper(),'/runs/sources/'+filename,'Download the fictional source file.'),(name+' deliverables','/runs/'+key+'.zip','Nine generated files from this test.'),(name+' recording','/runs/'+key+'.mp4','Narrated screen capture.'),(name+' captions','/runs/'+key+'.vtt','English WebVTT captions.')])
def link(url):
    return url if url.startswith('https://') else base+url
def row(title,url,desc):
    url=escape(link(url))
    return f'<a class="card" href="{url}" rel="noreferrer"><b>{escape(title)} ↗</b><p>{escape(desc)}</p><code>{url}</code></a>'
body=''.join(f'<section id="{key}"><h2>{i:02d} &nbsp; {escape(label)}</h2><div class="grid">'+''.join(row(*r) for r in rows)+'</div></section>' for i,(label,key,rows) in enumerate(sections,1))
nav=''.join(f'<a href="#{key}">{escape(label)}</a>' for label,key,_ in sections)
html="""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'"><title>Riseup Labs Studio · Owner guide</title>
<style>*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse 78% 580px at 78% 0,#482717,transparent),#101115;color:#f8f7f2;font:16px/1.52 system-ui,sans-serif}main{width:min(1150px,92%);margin:42px auto}h1{font-size:clamp(34px,5vw,68px);line-height:1.04;letter-spacing:-.055em;margin:15px 0}h2{font-size:clamp(20px,3vw,28px);letter-spacing:-.025em;color:#ffbd77;margin:44px 0 15px}p{margin:9px 0 17px;color:#d2cfd1;max-width:75ch}strong{color:#8ce4c2}small{font-weight:700;color:#ffa45e;letter-spacing:.13em}nav,.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:12px}nav{margin:25px 0}a{color:#ffd9ac;text-decoration:none}nav a,.card,aside{background:#1a1b20;border:1px solid #393941;border-radius:17px;padding:18px}nav a{padding:11px 16px}aside{background:linear-gradient(115deg,#182825,#181d20);border-color:#436559}aside a{display:inline-block;border-radius:12px;background:#ffb672;color:#191617;font-weight:650;padding:11px 15px}a:hover,a:focus-visible{border-color:#ff9c5b;outline:2px solid #ff9c5b;outline-offset:2px}.card{display:flex;flex-direction:column;min-width:0}.card p{font-size:15px}.card b{font-size:18px;color:#fff}code{font-size:13px;color:#96e4ce;overflow-wrap:anywhere;margin-top:auto}footer{padding:35px 0;color:#aaa}@media print{body,.card,aside,nav a{background:white;color:black}a,b,code,p,strong,small,h2,.card b{color:#111}.card{break-inside:avoid}nav{display:none}.grid{grid-template-columns:1fr 1fr}}</style></head><body><main><small>RISEUP LABS &nbsp; / &nbsp; STUDIO &nbsp; · &nbsp; OWNER GUIDE</small>
<h1>Your Studio directory</h1><p>Open the office, a private workspace or an administrator menu. Keep this guide on the owner’s computer. The live checklist records what still needs verification.</p>"""
html+='<nav>'+nav+'</nav><aside><strong>Private administrator record</strong><p>The owner-only file contains the administrator URL, email address and password on separate lines. Open it privately on this Mac. Do not forward it, add it to a repository or show it in a recording. This document contains no password.</p><a href="'+escape(credential.as_uri())+'">Open local sign-in record ↗</a><p>After a password change, update the private record securely. Studio never displays a saved password again. The Google sign-in belongs to the server’s Cindy Host. Member access is managed separately.</p></aside>'
html+=body+'<footer>Riseup Labs Studio · Private access guide · 15 December 2026</footer></main></body></html>'
output.write_text(html)
output.chmod(0o600)
print('Saved owner guide with',sum(len(rows) for _,_,rows in sections),'destinations.')
