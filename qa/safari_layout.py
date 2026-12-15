"""Serve a self-checking, loopback-only page to a real browser, without WebDriver.

Build web/dist first. Open the printed URL in desktop Safari. No login, real API,
uploads or external requests are required. Only fixed test labels and booleans
are written to the report. The operating system's popup is a separate visual test.
"""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import secrets
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
PAGE = r"""<!doctype html><html lang="en"><meta charset="utf-8"><title>Studio · Safari layout checks</title>
<style>body{background:#19191c;color:white;font:17px system-ui}p{color:#ffc185}iframe{border:none}</style>
<h1>Riseup Labs Studio</h1><p>Testing demo controls in this browser…</p><iframe title="Sample workspace"></iframe>
<script type="module">
const panel=document.querySelector('p'),frame=document.querySelector('iframe'),checks={}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const check=(label,ok)=>{checks[label]=!!ok;if(!ok)throw Error(label)}
async function until(test){
 for(let i=0;i<220;i++){const value=test();if(value)return value;await pause(100)}
 throw Error('Timed out')
}
const doc=()=>frame.contentDocument
const one=selector=>doc().querySelector(selector)
const press=label=>[...doc().querySelectorAll('button')].find(el=>(el.ariaLabel||el.textContent).trim()===label).click()
async function width(size){
 frame.style.width=size+'px';frame.style.height='800px';await pause(280)
}
async function fit(label,size){
 await width(size)
 check(label+' '+size+' width',doc().documentElement.scrollWidth<=size+1)
 const selects=[...doc().querySelectorAll('select')].filter(s=>s.offsetWidth)
 check(label+' '+size+' controls',selects.length>1&&selects.every(s=>{
  const box=s.getBoundingClientRect()
  return box.left>=-1&&box.right<=size+1&&box.height>=43&&
    (size>768||parseFloat(frame.contentWindow.getComputedStyle(s).fontSize)>=16)
 }))
}
function pick(select,i){
 select.focus();select.selectedIndex=i
 select.dispatchEvent(new frame.contentWindow.Event('change',{bubbles:true}))
}
try{
 await width(390)
 frame.src='/demo/login'
 await until(()=>one('.demo-access__quick'))
 check('sample login',doc().querySelectorAll('.demo-access__quick').length===2)
 press('Demo admin')
 await until(()=>one('#members'))
 for(const size of [320,390,768,1440])await fit('directory',size)
 const group=one('[aria-label="Project activity"]')
 const range=group.querySelector('[role=status]'),start=range.textContent
 group.querySelector('[aria-label="Next Project activity page"]').click();await pause(200)
 check('report pagination',range.textContent!==start)
 const stage=group.querySelector('.tools select')
 pick(stage,1);await pause(200)
 check('stage filter',stage.selectedIndex===1&&range.textContent!==start)
 press('Connectors');await until(()=>one('.cc-connectors'))
 for(const size of [320,390,768,1440])await fit('connectors',size)
 const count=()=>doc().querySelectorAll('.cc-list button').length
 check('first five connectors',count()===5)
 const size=one('select[aria-label="Connectors per page"]')
 pick(size,size.options.length-1);await pause(250)
 check('all connectors',count()===10)
 press('Audit log');await until(()=>one('.cc-audit'))
 for(const size of [320,390,768,1440])await fit('audit',size)
 const actor=one('select[aria-label="Audit actor"]')
 pick(actor,1);await pause(240)
 check('audit filter',actor.selectedIndex===1)
 press('Exit demo');await until(()=>one('.demo-access'))
 check('no API',!frame.contentWindow.performance.getEntriesByType('resource').some(r=>r.name.includes('/api/')))
 checks.complete=true
}catch(e){checks.complete=false;panel.textContent='Check stopped. Review the local result.'}
const passed=Object.values(checks).filter(Boolean).length
const res=await fetch(location.pathname,{method:'POST',body:JSON.stringify(checks)})
if(res.ok&&checks.complete){frame.remove();panel.textContent=passed+' checks passed. You can close this test page.'}
</script></html>"""

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=5264)
    parser.add_argument('--output', type=Path, default=ROOT / 'qa/artifacts/safari-layout.json')
    args = parser.parse_args()
    endpoint = '/check-' + secrets.token_hex(12)
    dist = ROOT / 'web/dist'
    assert (dist / 'index.html').is_file()

    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *a, **kw):
            super().__init__(*a, directory=str(dist), **kw)

        def log_message(self, *a):
            pass

        def do_GET(self):
            path = urlsplit(self.path).path
            if path == endpoint:
                self.send_response(200)
                self.send_header('Content-Type', 'text/html; charset=utf-8')
                self.send_header('Cache-Control', 'no-store')
                self.send_header('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'")
                self.end_headers()
                self.wfile.write(PAGE.encode())
            elif path == '/demo/login':
                self.path = '/index.html'
                super().do_GET()
            elif path.startswith('/api/') or '..' in path or not re.fullmatch(r'/[a-zA-Z0-9_./-]+\.(?:js|css|woff2|png|svg|ico|jpg|json)', path):
                self.send_error(404)
            else:
                super().do_GET()

        def do_POST(self):
            if self.path != endpoint or self.headers.get('Origin') != origin:
                return self.send_error(403)
            size = int(self.headers.get('Content-Length', 0))
            if not 0 < size < 5000:
                return self.send_error(400)
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict) or not all(re.fullmatch('[a-zA-Z0-9 ]{1,60}', k) and type(v) is bool for k, v in data.items()):
                return self.send_error(400)
            ua = self.headers.get('User-Agent', '')
            version = re.search(r'Version/([\d.]+).*Safari/', ua)
            result = {'desktopSafari': version.group(1) if version and 'Macintosh' in ua else None,
                      'checks': data, 'passed': data.get('complete') is True and all(data.values()) and len(data) >= 30}
            args.output.parent.mkdir(parents=True, exist_ok=True)
            args.output.write_text(json.dumps(result, indent=2) + '\n')
            self.send_response(204)
            self.end_headers()
            print(result['desktopSafari'], result['passed'], len(data), flush=True)
            server.shutdown()

    server = ThreadingHTTPServer(('127.0.0.1', args.port), Handler)
    origin = 'http://127.0.0.1:' + str(server.server_port)
    print(origin + endpoint, flush=True)
    server.serve_forever()

if __name__ == '__main__':
    main()
