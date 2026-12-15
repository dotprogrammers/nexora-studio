// Only the live report copies use shared site assets. The originals remain portable.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
for (const name of readdirSync('dist/verification').filter(n=>n.endsWith('.html'))) {
  const file='dist/verification/'+name
  let markup=readFileSync(file,'utf8')
  if(!markup.includes('</head>')) markup=markup.replace('</style>','</style></head><body>')
  const link=name==='responsive.html'?'':'<a href="/verification/responsive.html">Browser checks</a>'
  writeFileSync(file, markup.replace('</head>','<link rel="stylesheet" href="/ambient.css"><script defer src="/ambient.js"></script><style>body{overflow-wrap:anywhere}img{max-width:100%} .report-tools{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:20px;flex-wrap:wrap}</style></head>')
    .replace('<body>','<body><nav class="report-tools" aria-label="Studio"><a href="/progress">← Delivery report</a>'+link+'<button type="button" data-motion-control aria-label="Background motion"></button></nav>'))
}

// The downloadable review has the same filters and evidence as the live checklist.
const fromDist=name=>readFileSync('dist/'+name,'utf8')
const embed=(name,mime)=>'data:'+mime+';base64,'+readFileSync('dist/'+name).toString('base64')
const status=JSON.parse(fromDist('progress.json'))
const report=fromDist('progress.html')
 .replace('const saved=null',()=> 'const saved='+JSON.stringify(status).replaceAll('<','\\u003c'))
 .replace('<link rel="stylesheet" href="/ambient.css">',()=>'<style>'+fromDist('ambient.css')+'</style>')
 .replace('<script defer src="/ambient.js"></script>','')
 .replace('</body>',()=>'<script>'+fromDist('ambient.js')+'</script></body>')
 .replace('/host-grotesk-latin.woff2',embed('host-grotesk-latin.woff2','font/woff2'))
 .replace('/logo.png',embed('logo.png','image/png'))
 .replaceAll('href="/','href="https://studio.rultest5.com/')
 .replace('Open office ↗','Live checklist ↗').replace('href="https://studio.rultest5.com/"','href="https://studio.rultest5.com/progress"')
writeFileSync('dist/requirements-review.html',report)
