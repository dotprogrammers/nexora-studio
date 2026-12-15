from pathlib import Path
import json,datetime,sys
file=Path('web/public/progress.json')
init=[['Private repository','verified','Isolated workspace and first checkpoint pushed.'],['Hosting & recovery','building','Dedicated HTTPS site, PostgreSQL and daily recovery checks.'],['Interactive office','building','Six animated desks, workstation selection and mobile view.'],['Sign-in & admin','building','Private accounts, profiles, model preferences and controls.'],['Project intake','building','Briefs, documents, design references and private project folders.'],['Decisions & feedback','building','Approval gates, assignment tracking and change requests.'],['Cindy runtime','building','Checking official Linux support and isolated deployment options.'],['Agent skills','building','Selecting relevant roles and licensed skill files only.'],['Usage & secrets','building','Actual usage, working time and isolated encrypted secret storage.'],['Reports & documentation','building','PDFs, slide decks, subtitles and a public walkthrough.'],['Client apps','building','Android, iOS, macOS, Windows and Linux packaging.'],['QA & security','building','Independent checks of the public site and private flows.'],['Real AI execution','pending','Requires a verified provider connection and authorized data flow.'],['Release automation','pending','Separate dev, staging and production approvals and release evidence.']]
d=json.loads(file.read_text()) if file.exists() else {'items':init}
for x in sys.argv[1:]:
 i,state,note,*gap=x.split('|',3)
 row=d['items'][int(i)]
 remaining='' if state=='verified' else (gap[0] if gap else (row[3] if len(row)>3 else ''))
 if state not in {'verified','building','blocked','pending'} or (state!='verified' and not remaining):
  raise SystemExit('Use index|status|evidence|remaining work for unfinished requirements')
 row[1:]=[state,note,remaining]
d['at']=datetime.datetime.now(datetime.timezone.utc).isoformat()
file.write_text(json.dumps(d,indent=2,ensure_ascii=False)+'\n')
