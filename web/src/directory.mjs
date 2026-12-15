export const normalized = value => String(value ?? '').trim().toLowerCase().replace(/[-_\s]+/g,' ')

export function matching(rows, query, filter, text, group) {
  const terms = normalized(query).split(' ')
  return rows.filter(row => {
    if (filter && group(row) !== filter) return false
    const record = normalized(text(row))
    return terms.every(word => record.includes(word))
  })
}

export function paginate(rows, size, wanted) {
  const pages = Math.max(1, Math.ceil(rows.length/size))
  const page = Math.min(Math.max(wanted, 1), pages)
  const start = (page-1)*size
  return {page, pages, start, visible: rows.slice(start, start+size)}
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
