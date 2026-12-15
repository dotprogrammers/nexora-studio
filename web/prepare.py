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

# These optional engineering guides are assigned only for structured designs.
engineering=root/'harness/engineering'
index={}
for entry in json.loads((engineering/'skills.json').read_text())['skills']:
 key=valid(entry['id'])
 if key in skills or key in index or entry['path']!='skills/'+key+'/SKILL.md' or not entry['agentIds'] or not set(entry['agentIds'])<={r['id'] for r in roles}:
  raise ValueError('Unknown engineering role or conflicting guide '+key)
 folder=engineering/'skills'/key
 source=json.loads((folder/'source.json').read_text())
 if source['authored'] is not True or source['license']!='MIT' or not source['sources'] or not all(urlsplit(u).scheme=='https' and urlsplit(u).hostname and not urlsplit(u).username for u in source['sources']):
  raise ValueError('Invalid engineering guide provenance')
 index[key]={'package':'engineering','agentIds':entry['agentIds'],'files':{name:hashlib.sha256((folder/name).read_bytes()).hexdigest() for name in ('SKILL.md','source.json')}}
catalog=json.loads((engineering/'catalog.json').read_text())
if catalog['schema']!='studio.catalog/v1' or set(catalog)!={'schema','stacks','targets'}:
 raise ValueError('Unexpected public catalog properties')
for item in catalog['stacks']+catalog['targets']:
 if not re.fullmatch(r'[a-z][a-z0-9-]{0,39}',item['id']):raise ValueError('Invalid planning identifier '+item['id'])
 if set(item)!={'id','name','family','checks','sources'}:
  raise ValueError('Unexpected public catalog entry')
for file,value in [(root/'harness/engineering-index.json',index),(root/'web/public/engineering-catalog.json',catalog)]:
 output=json.dumps(value,ensure_ascii=False,indent=2)+'\n'
 if not file.exists() or file.read_text()!=output:file.write_text(output)
print(f'{len(index)} optional engineering skills, {len(catalog["stacks"])} stacks and {len(catalog["targets"])} targets for planning')
