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
