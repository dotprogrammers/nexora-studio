"""Local, single-use socket bridge. No browser, project files, account data or shell commands enter the Host prompt."""
import http.client,json,sys,os,time,signal
from pathlib import Path
from uuid import uuid4
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parent
PROFILE=ROOT/'.state/profile'
MODELS=('openai/gpt-5.6-luna','google/gemini-3.6-flash','deepseek/deepseek-v4-flash')
def chat_payload(request):
    model=request['model']
    if model not in MODELS:raise ValueError('model')
    if request.get('check') is True:
        if set(request)!={'check','model'}:raise ValueError('check')
        return model,'Only reply OK. Do not call any tools or access files.'
    engineering=request.get('engineering') is True
    expected={'roles','model','engineering'} if engineering else {'roles','model'}
    if set(request)!=expected:raise ValueError('shape')
    agents={r['id']:r for r in json.loads((ROOT.parent/'pack/registry.json').read_text())['agents']}
    extension_file=ROOT.parent/'extensions/registry.json'
    if extension_file.is_file():
        for role in json.loads(extension_file.read_text())['agents']:
            if role['id'] in agents:raise ValueError('duplicate role')
            agents[role['id']]=role
    if engineering:
        guides=json.loads((ROOT.parent/'engineering-index.json').read_text())
        for name,guide in guides.items():
            if not name.startswith('engineering-') or not name.isascii() or not name.replace('-','').isalnum():
                raise ValueError('guide')
            for role_id in guide['agentIds']:
                agents[role_id]['skills'].append(name)
    roles=request['roles']
    if type(roles)!=list or not 1<=len(roles)<=len(agents) or len(set(roles))!=len(roles):raise ValueError('roles')
    lines=[]
    for key in roles:
        role=agents[key]
        lines.append(role['name']+' — '+role['description']+' Skills: '+', '.join(role['skills']))
    return model,('Review this proposed software team. Use only the role descriptions below. Do not access tools or files. '
        'Give a concise checklist of the most important handoffs, acceptance evidence and decisions before implementation. '
        'Do not claim any work or release has already occurred. Use at most 160 words.\n'+'\n'.join(lines))
def reply(stream,sid,cid):
    session=done=False;answer='';name='';data=None;tokens=None
    for line in stream:
        if len(line)>1024*1024:raise ValueError('size')
        text=line.decode().rstrip('\r\n')
        if text.startswith('event:'):name=text[6:].strip()
        elif text.startswith('data:'):data=json.loads(text[5:])
        elif not text:
            if name=='end':
                if session and done and answer and len(answer)<=8000:return {'answer':answer,'tokens':tokens}
                raise ValueError('no terminal reply')
            e=data or {};name='';data=None
            if e.get('sessionId')!=sid:continue
            kind=e.get('type')
            if kind=='session' and e.get('clientId')==cid:session=True
            if cid not in (e.get('inputClientId'),e.get('autoResumeOf')) or e.get('turnScope')=='background':continue
            d=e.get('data') or {}
            if kind=='error' and d.get('isTerminal',not d.get('willRetry',False)):raise ValueError('declined')
            if kind=='text' and d.get('isFinal') and not e.get('standaloneText') and d.get('phase') in (None,'final_answer'):answer=d.get('text','').strip()
            if kind=='done' and not e.get('silentStopPending') and e.get('turnContinuationId') is None:
                if d.get('cancelled') or d.get('status') not in (None,'completed') or (d.get('raw') or {}).get('status') not in (None,'completed'):raise ValueError('cancelled')
                u=d.get('usage') or {}
                total=u.get('total_tokens',u.get('totalTokens'))
                if type(total)==int and total>=0:tokens=total
                answer=(d.get('result') or answer).strip()
                done=True
    raise ValueError('disconnected')
def invoke(request):
    model,prompt=chat_payload(request)
    endpoint=json.loads((PROFILE/'host-endpoint.json').read_text())
    url=urlsplit(endpoint['baseUrl'])
    if not url.port or endpoint['baseUrl'] not in (f'http://127.0.0.1:{url.port}',f'http://[::1]:{url.port}'):raise ValueError('endpoint')
    hdr={'Content-Type':'application/json','Authorization':'Bearer '+(PROFILE/'host-api-token').read_text().strip(),'x-cindy-host-instance':endpoint['instanceId']}
    conn=http.client.HTTPConnection(url.hostname,url.port,timeout=145)
    try:
        conn.request('POST','/api/providers','{}',hdr);r=conn.getresponse()
        if r.status!=200:raise ValueError('provider')
        catalog=json.load(r)
        if not any(p['id']=='xd' and p.get('connected') and any(m.get('id')==model and m.get('availability')=='available' for m in p['models'].get('codex',[])) for p in catalog['providers']):raise ValueError('route')
        sid,cid=str(uuid4()),str(uuid4())
        conn.request('POST','/chat',json.dumps(dict(sessionId=sid,clientId=cid,model=model,agentKind='codex',prompt=prompt)),hdr)
        response=conn.getresponse()
        if response.status!=200 or response.headers.get_content_type()!='text/event-stream':raise ValueError('stream')
        result=reply(response,sid,cid)
        if request.get('check') and result['answer']!='OK':raise ValueError('unexpected check')
        return {**result,'model':model,'ok':True,'session':sid}
    finally:conn.close()
if __name__=='__main__':
    signal.alarm(170)
    try:print(json.dumps(invoke(json.loads(sys.stdin.buffer.readline(4097)))))
    except Exception:print(json.dumps({'ok':False,'error':'Cindy did not confirm completion. Review provider access and available budget.'}))
