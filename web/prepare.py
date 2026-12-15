"""Prepare the active role directory and integrity data for project-scoped skills."""
import hashlib, json, re
from pathlib import Path
from urllib.parse import urlsplit

root=Path(__file__).resolve().parents[1]
p=root/'harness/pack'
data=json.loads((p/'registry.json').read_text())
roles=[]
for a in data['agents']:
 text=(p/a['instructions']).read_text()
 roles.append({**a,'steps':[line[3:] for line in text.splitlines() if line[:1].isdigit() and line[1:3]=='. '], 'handoff':text.partition('## Required handoff')[2].strip().split('\n')[0]})
skills={s['id']:json.loads((p/s['provenance']).read_text())['url'] for s in data['skills']}
extensions=root/'harness/extensions'
manifest={'agents':[],'skills':{}}
def valid(name):
 if not re.fullmatch(r'[a-z0-9][a-z0-9-]{1,95}',name):
  raise ValueError('Invalid identifier')
 return name
for group in ['creative','publishing']:
 directory=extensions/group
 for item in json.loads((directory/'roles.json').read_text()):
  rid=valid(item['id'])
  if any(r['id']==rid or r['name']==item['name'] for r in roles) or not item['steps'] or not item['skills']:
   raise ValueError('Incomplete or duplicate role '+rid)
  for skill in item['skills']:
   folder=directory/'skills'/valid(skill)
   meta=json.loads((folder/'source.json').read_text())
   source=urlsplit(meta['sourceUrl'])
   if not (meta['authored'] is True and meta['license']=='MIT' and source.scheme=='https' and source.hostname and not source.username):
    raise ValueError('Invalid source metadata for '+skill)
   hashes={name:hashlib.sha256((folder/name).read_bytes()).hexdigest() for name in ('SKILL.md','source.json')}
   if skill in skills and (skill not in manifest['skills'] or manifest['skills'][skill]['files']!=hashes):
    raise ValueError('Conflicting skill '+skill)
   manifest['skills'][skill]={'package':group,'files':hashes}
   skills[skill]=meta['sourceUrl']
  roles.append(item)
  manifest['agents'].append(item)
for file,value in [(root/'web/src/catalog.json',{'roles':roles,'skills':skills}),(extensions/'registry.json',manifest)]:
 output=json.dumps(value,ensure_ascii=False,indent=2)+'\n'
 if not file.exists() or file.read_text()!=output:file.write_text(output)
print(f'{len(roles)} roles, {len(skills)} skills, {sum(len(r["skills"]) for r in roles)} assignments')
