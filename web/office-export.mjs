// Package the same public simulation for local viewing. No API client or private views.
import {build} from 'vite'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'

const main=readFileSync('src/main.jsx','utf8')
const samples=main.match(/const samples=\[[\s\S]*?\]\]\nfunction Brand/)[0].split('\nfunction Brand')[0]
const moduleId=resolve('src/offline-entry.jsx')
const entry=[
  "import React,{useState} from 'react'",
  "import {createRoot} from 'react-dom/client'",
  "import './studio.css'",
  "import TeamFloor from './TeamFloor.jsx'",
  samples,
  "function Local(){const [i,set]=useState(0);return <TeamFloor samples={samples} selected={i} select={set}/>}",
  "createRoot(document.getElementById('floor')).render(<Local/>)"
].join('\n')
const out=await build({
  configFile:false,publicDir:false,logLevel:'error',define:{'process.env.NODE_ENV':'"production"'},
  plugins:[{name:'studio-offline',resolveId:id=>id===moduleId?moduleId:null,load:id=>id===moduleId?entry:null}],
  build:{write:false,cssCodeSplit:false,lib:{entry:moduleId,name:'StudioOffice',formats:['iife']},
    rolldownOptions:{output:{codeSplitting:false}}}
})
const items=(Array.isArray(out)?out[0]:out).output
const scripts=items.filter(item=>item.type==='chunk')
if(scripts.length!==1) throw new Error('Expected a single self-contained script')
const script=scripts[0].code.replace(/<\/script/gi,'<\\/script')
function data(file,mime){return 'data:'+mime+';base64,'+readFileSync('public/'+file).toString('base64')}
const css=items.filter(item=>item.fileName.endsWith('.css')).map(item=>item.source).join('\n')
  .replace(/url\(["']?\/([a-z-]+\.woff2|office\.jpg)["']?\)/g,(_,file)=>'url('+data(file,file.endsWith('jpg')?'image/jpeg':'font/woff2')+')')
if(!css.includes('.office-stage')||css.includes('url(/')) throw new Error('Unembedded office styles')
const notices=['three','react','react-dom','scheduler','lucide-react'].map(name=>
  name+'\n'+readFileSync('node_modules/'+name+'/LICENSE','utf8')).join('\n\n')
const ambientCSS=readFileSync('public/ambient.css','utf8')
const ambientJS=readFileSync('public/ambient.js','utf8')
const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<title>Team floor • Riseup Labs Studio</title><style>'+css+ambientCSS+
  '.offline button{margin-right:6px}.offline{color:#ffbe90;font-size:14px}.offline a{color:#ece9e5} @media(max-width:600px){.offline a{display:none}.offline{font-size:12px}.offline button{margin-right:2px}.bar{gap:4px}.bar .brand{font-size:15px;gap:6px}}</style>'+
  '<body><header class="top"><div class="wrap bar"><div class="brand"><img alt="Riseup Labs" src="'+data('logo.png','image/png')+'"><i></i>Studio</div>'+
  '<div class="offline"><button type="button" data-motion-control aria-label="Background motion"></button> Offline demo &nbsp; <a href="https://studio.rultest5.com/office">Online office ↗</a></div></div></header>'+
  '<main id="floor" class="studio-home"></main><script>'+ambientJS+'</script><script>'+script+'</script><template id="library-notices">'+notices.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</template></body></html>'
writeFileSync(process.argv[2]||'dist/office-demo.html',html)
console.log('Offline office',Buffer.byteLength(html),'bytes')
