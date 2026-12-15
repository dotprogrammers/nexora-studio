export const normalized = value => String(value ?? '').trim().toLowerCase().replace(/[-_\s]+/g,' ')

export function matching(rows, query, filter, text, group) {
  const terms = normalized(query).split(' ').filter(Boolean)
  const readText = typeof text === 'function' ? text : row => row && typeof row === 'object' ? Object.values(row).join(' ') : row
  const readGroup = typeof group === 'function' ? group : () => ''
  return (Array.isArray(rows) ? rows : []).filter(row => {
    if (selectionValue(filter) && selectionValue(readGroup(row)) !== selectionValue(filter)) return false
    const record = normalized(readText(row))
    return terms.every(word => record.includes(word))
  })
}

// Empty and absent values mean no selection, not a stringified "undefined" filter.
export const selectionValue = value => ['string','number','boolean'].includes(typeof value)
  && (typeof value !== 'number' || Number.isFinite(value)) ? String(value).trim() : ''

const positiveInteger = (value, fallback) => {
  const number = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN
  return Number.isFinite(number) && number >= 1 ? Math.min(Math.floor(number),Number.MAX_SAFE_INTEGER) : fallback
}

export function pageSizes(size = 6) {
  const base = positiveInteger(size,6)
  return [...new Set([base,base*2,base*4].map(number => Math.min(number,Number.MAX_SAFE_INTEGER)))]
}

export function paginate(rows, size, wanted) {
  const records = Array.isArray(rows) ? rows : []
  const perPage = positiveInteger(size,6)
  const pages = Math.max(1, Math.ceil(records.length/perPage))
  const page = Math.min(positiveInteger(wanted,1), pages)
  const start = (page-1)*perPage
  const visible = records.slice(start, start+perPage)
  return {page, pages, start, visible, end:start+visible.length, total:records.length}
}

// Always expose the first/last page; gaps are stable tokens rather than fake buttons.
export function pageNumbers(page, count) {
  const pages = positiveInteger(count,1)
  const current = Math.min(positiveInteger(page,1),pages)
  if (pages <= 7) return Array.from({length:pages},(_,index) => index+1)
  const start = Math.max(2,Math.min(current-1,pages-3))
  const end = Math.min(pages-1,Math.max(current+1,4))
  const numbers = [1]
  if (start > 2) numbers.push('before')
  for (let value=start;value<=end;value++) numbers.push(value)
  if (end < pages-1) numbers.push('after')
  numbers.push(pages)
  return numbers
}

export function filterOptions(rows, value) {
  if (!Array.isArray(rows) || typeof value !== 'function') return []
  return [...new Set(rows.map(row => selectionValue(value(row))).filter(Boolean))]
    .sort((a,b) => a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'}))
}

export function directoryFacets(facets) {
  const seen = new Set()
  return (Array.isArray(facets) ? facets : []).filter(facet => {
    if (!facet || typeof facet.label !== 'string' || !facet.label.trim() || typeof facet.value !== 'function') return false
    const key = normalized(facet.label)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }).map(facet => ({label:facet.label.trim(),value:facet.value}))
}

export function withFacets(rows, facets, selections) {
  const selected = directoryFacets(facets).filter(facet => selections &&
    Object.prototype.hasOwnProperty.call(selections,facet.label) && selectionValue(selections[facet.label]))
  return (Array.isArray(rows) ? rows : []).filter(row => selected.every(facet =>
    selectionValue(facet.value(row)) === selectionValue(selections[facet.label])))
}

// CSV files may be opened in a spreadsheet. Never treat a user-entered cell as a formula.
export function csv(rows) {
  return '\ufeff'+rows.map(row=>row.map(cell=>{
    let value=String(cell??'').replaceAll('\0','')
    if (/^\s*[=+@-]|^[\r\n\t]/u.test(value)) value="'"+value
    return '"'+value.replaceAll('"','""')+'"'
  }).join(',')).join('\r\n')+'\r\n'
}

export function providerOptions(text) {
  let data
  try {data=JSON.parse(text.replace(/^\ufeff/,''))} catch {throw Error('Choose valid JSON with provider names and lists of models.')}
  if (!data || Array.isArray(data) || typeof data!=='object' || !Object.keys(data).length || Object.keys(data).length>12)
    throw Error('Supply between 1 and 12 named providers.')
  for (const [name,models] of Object.entries(data)) {
    if (!/^[\w .-]{1,50}$/.test(name) || !name.trim() || /^\d+$/.test(name) || ['__proto__','constructor','prototype'].includes(name))
      throw Error('Use a valid provider name with up to 50 characters.')
    if (!Array.isArray(models) || !models.length || models.length>20 ||
        models.some(m=>typeof m!=='string' || !m.trim() || m.length>100))
      throw Error('Each provider needs 1–20 model names of up to 100 characters.')
  }
  return data
}

export const extensions='txt md csv json pdf docx fig png jpg jpeg webp'.split(' ')
export function validateSource(file,maxMB) {
  if(!file?.name)return
  if(!file.name.includes('.') || !extensions.includes(file.name.split('.').pop().toLowerCase()))
    throw Error('Unsupported file. Choose a document, text file, image or Figma file from the list.')
  if(!file.size)throw Error('This file is empty. Choose a different file.')
  if(file.size>maxMB*1024*1024)throw Error('This file exceeds the '+maxMB+' MB upload limit.')
}
