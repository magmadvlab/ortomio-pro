import { calendarDate } from './qdcaCompliance'

export const importColumns=['id','data','coltura','prodotto','dose','unita','area_m2','autorizzazione','avversita','operatore','supporto','annotazione','conversione','riferimento']

export function readCsv(text:string) {
  if(text.length>2*1024*1024)throw new Error('CSV troppo grande')
  const sep=text.split(/\r?\n/,1)[0].includes(';')?';':','
  const rows:string[][]=[]
  let cell='', row:string[]=[], quoted=false
  for(let i=0;i<text.length;i++){
    const c=text[i]
    if(c==='"'){
      if(quoted && text[i+1]==='"'){cell+='"'; i++}
      else quoted=!quoted
    }else if(!quoted && (c===sep||c==='\n')){
      row.push(cell.trim()); cell=''
      if(c==='\n'){rows.push(row);row=[]}
      if(rows.length>501||row.length>30) throw new Error('Massimo 500 righe e 30 colonne.')
    }else cell+=c
  }
  if(quoted)throw new Error('Virgolette non chiuse.')
  if(row.length||cell.trim())rows.push([...row,cell.trim()])
  return rows
}

// Solo due parti XLSX, nessuna relazione esterna o formula. Limite anche dopo decompressione.
export async function readWorkbook(buffer:Uint8Array) {
  const {Unzip,UnzipInflate}=await import('fflate')
  const files=new Map<string,Uint8Array[]>()
  let size=0
  const zip=new Unzip(file=>{
    if(!['xl/worksheets/sheet1.xml','xl/sharedStrings.xml'].includes(file.name))return
    if(files.has(file.name))throw new Error('Foglio duplicato')
    const chunks:Uint8Array[]=[]
    files.set(file.name,chunks)
    file.ondata=(error,data)=>{
      if(error)throw error
      size+=data.byteLength
      if(size>4*1024*1024)throw new Error('Foglio troppo grande')
      chunks.push(data.slice())
    }
    file.start()
  })
  zip.register(UnzipInflate)
  for(let i=0;i<buffer.length;i+=2048)zip.push(buffer.subarray(i,i+2048),i+2048>=buffer.length)
  function xml(name:string){
    const decoder=new TextDecoder('utf-8',{fatal:true})
    const data=(files.get('xl/'+name+'.xml')??[]).map(b=>decoder.decode(b,{stream:true})).join('')+decoder.decode()
    if(/<!DOCTYPE|<!ENTITY/i.test(data))throw new Error('XML non ammesso')
    const doc=new DOMParser().parseFromString(data||'<empty/>','application/xml')
    if(doc.querySelector('parsererror'))throw new Error('Documento illeggibile')
    return doc
  }
  const strings=Array.from(xml('sharedStrings').querySelectorAll('si'),n=>n.textContent??'')
  const sheet=xml('worksheets/sheet1')
  if(sheet.querySelector('f'))throw new Error('Esporta solo valori, senza formule.')
  const rows=sheet.querySelectorAll('row')
  if(rows.length>501) throw new Error('Massimo 500 righe')
  return Array.from(rows,row=>{
    const result:string[]=[]
    for(const c of Array.from(row.querySelectorAll('c'))){
      const letter=c.getAttribute('r')?.match(/^([A-Z])\d+$/)?.[1]
      if(!letter)throw new Error('Colonna fuori modello')
      const v=c.querySelector('v')?.textContent??''
      result[letter.charCodeAt(0)-65]=(c.getAttribute('t')==='s'?strings[Number(v)]:c.getAttribute('t')==='inlineStr'?c.textContent:v)??''
    }
    return result
  })
}

function iso(value:string) {
  const date=value.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/,'$3-$2-$1')
  return /^\d{4}-\d{2}-\d{2}$/.test(date)?calendarDate(date):''
}
const units:Record<string,string>={kg:'kg',l:'L',g:'g',ml:'ml','kg/ha':'kg_per_ha','l/ha':'l_per_ha','g/m²':'g_per_sqm'}
export function previewImport(rows:string[][],today:string){
  const headers=rows[0]?.map(v=>v.trim().toLowerCase())
  if(!headers||rows.length>501||new Set(headers).size!==headers.length||!importColumns.slice(0,7).every(h=>headers.includes(h))||
    headers.some(h=>!importColumns.includes(h)))throw new Error('Verifica intestazioni e limite di 500 righe con il modello.')
  return rows.slice(1).map((cells,i)=>{
    const get=(name:string)=>cells[headers.indexOf(name)]?.trim()??''
    const number=(s:string)=>/^\d+([.,]\d+)?$/.test(s)?Number(s.replace(',','.')):0
    const row={id:get('id'),date:iso(get('data')),crop:get('coltura'),product:get('prodotto'),dose:number(get('dose')),
      unit:units[get('unita').toLowerCase()],area:number(get('area_m2')),authorization:get('autorizzazione')||undefined,
      pest:get('avversita')||undefined,operator:get('operatore')||undefined,medium:get('supporto')||'ignoto',
      firstNote:iso(get('annotazione'))||undefined,converted:iso(get('conversione'))||undefined,reference:get('riferimento')||undefined}
    const error=cells.length>headers.length||cells.some(c=>/^\s*[=@+-]/.test(c)||c.length>500)?'Cella non ammessa':
      !row.id||row.id.length>100||!row.product||!row.crop?'ID, prodotto o coltura mancanti':
      !row.date||row.date>today||get('annotazione')&&!row.firstNote||get('conversione')&&!row.converted||
      row.firstNote&&(row.firstNote<row.date||row.firstNote>today)||row.converted&&(row.converted<(row.firstNote||row.date)||row.converted>today)?'Date non valide':
      !row.dose||!row.area||!Number.isFinite(row.dose+row.area)||!Object.hasOwn(units,get('unita').toLowerCase())?'Verifica dose, unità e superficie':
      !['ignoto','carta','digitale'].includes(row.medium)?'Supporto non valido':''
    return {line:i+2,row,error}
  }).filter(({line})=>rows[line-1].some(c=>c.trim()))
}
