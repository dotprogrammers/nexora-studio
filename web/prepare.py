import json,pathlib
p=pathlib.Path('../harness/pack')
data=json.loads((p/'registry.json').read_text())
roles=[]
for a in data['agents']:
 text=(p/a['instructions']).read_text()
 roles.append({**a,'steps':[line[3:] for line in text.splitlines() if line[:1].isdigit() and line[1:3]=='. '], 'handoff':text.partition('## Required handoff')[2].strip().split('\n')[0]})
skills={s['id']:json.loads((p/s['provenance']).read_text())['url'] for s in data['skills']}
pathlib.Path('src/catalog.json').write_text(json.dumps({'roles':roles,'skills':skills},ensure_ascii=False,indent=2)+'\n')
