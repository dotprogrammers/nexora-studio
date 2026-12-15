// Department assignments for the public roster. Reporting relationships illustrate
// support roles and never grant authority over a project or a connected account.
const groups=[
 ['Direction','connector','project-management','sop-project-analyzer'],
 ['Engineering','software-architect','software-engineer','frontend','backend','mobile-app-development','database-management'],
 ['Assurance','sqa','cyber-security','security-compliance','guardian'],
 ['Creative','uiux','graphic-designer','presentation-creative','content-creator'],
 ['Growth','marketing','social-media-manager','social-media-marketing','content-planner','content-writer'],
 ['Publishing','devops','site-reliability','google-play-publisher','app-store-publisher'],
 ['Knowledge','skill-creator','feedback','report-documentation']
]
export function departmentRoster(roles){
 const byRole=new Map(roles.map(r=>[r.id,r]))
 const seats=[]
 for(const [department,head,...team] of groups){
  for(const role of [head,...team]){
   const id=role+'-agent',person=byRole.get(id)
   if(!person)continue
   seats.push({...person,department,parentId:role===head?null:head+'-agent',status:'Idle'})
   byRole.delete(id)
  }
 }
 for(const role of byRole.values())seats.push({...role,department:role.group,parentId:null,status:'Idle'})
 return seats
}
