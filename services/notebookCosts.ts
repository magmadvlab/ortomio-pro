import type {ElaborationEntry} from './notebookOperationEntries'
import {measuredAreas} from './notebookAreaReport'
import {readCsv} from './notebookImport'
import {z} from 'zod'
const amount=z.number().nonnegative().max(9999999)
export const recordedCost=z.strictObject({
  crop:z.string().max(200),operator:z.string().max(200),machine:z.string().max(200),
  hours:amount,rate:amount,machineHours:amount,machineRate:amount,supplies:amount,
  external:amount,other:amount,reference:z.string().trim().min(1).max(200)
})
export type CostInputs=z.infer<typeof recordedCost>
export const costKey=(row:Pick<ElaborationEntry,'sourceTable'|'sourceId'|'kind'>)=>JSON.stringify([row.sourceTable,row.sourceId,row.kind])
export const roundEur=(v:number)=>Math.round((v+Number.EPSILON)*100)/100
export function recordedTotal(c:CostInputs){
  return roundEur(roundEur(c.hours*c.rate)+roundEur(c.machineHours*c.machineRate)+c.supplies+c.external+c.other)
}
export function costGroups(input:{entry:ElaborationEntry;amount?:number}[]){
  const groups=new Map<string,typeof input>()
  const seen=new Set<string>()
  for(const row of input){
    const e=row.entry,k=costKey(e)
    if(seen.has(k)||e.details.voided_at)continue
    seen.add(k)
    const group=JSON.stringify([e.parcelId,e.crop,e.parcelId?'':e.parcel])
    const rows=groups.get(group)??[]
    rows.push(row)
    groups.set(group,rows)
  }
  return Array.from(groups,([id,rows])=>{
    const first=rows[0].entry
    const valued=rows.filter(r=>r.amount!=null)
    const subtotal=roundEur(valued.reduce((n,r)=>n+(r.amount??0),0))
    const areas=measuredAreas(rows.map(({entry:e})=>{
      const d=e.details
      const area=d.area_treated??d.area_applied??d.area_m2
      return {sourceTable:e.sourceTable,sourceId:e.sourceId,kind:e.kind,parcelId:e.parcelId,
        areaSqm:area,wholeParcel:d.wholeParcel===true||e.fertilization?.wholeParcel===true||
          (typeof d.registered_parcel_sqm==='number'&&d.registered_parcel_sqm===area)}
    }))
    const sqm=areas&&areas.measured===rows.length?areas.unique:null
    return {id,plot:first.parcel,plotId:first.parcelId,crop:first.crop,subtotal,count:rows.length,valued:valued.length,sqm,
      perHa:sqm&&valued.length===rows.length?roundEur(subtotal*10000/sqm):null}
  })
}

export const priceHeader='progressivo;prodotto;unita;causale;quantita;prezzo_unitario'
export function weightedStock(text:string){
  const [header,...lines]=readCsv(text.replace(/^\uFEFF/,''))
  if(header?.join(';')!==priceHeader||!lines.length)throw Error('Usa il modello di valorizzazione.')
  const stock=new Map<string,{product:string;unit:string;quantity:number;value:number}>()
  let last=0
  for(const [index,line] of lines.entries()){
    const [seq,product,unit,reason,quantity,price]=line
    const fail=()=>{throw Error('Controlla progressivo, quantità, prezzo e saldo alla riga '+(index+2))}
    const numeric=(s:string)=>/^\d{1,8}([.,]\d{1,6})?$/.test(s)?Number(s.replace(',','.')):NaN
    if(line.length!==6||!product||!unit||!/^\d{1,9}$/.test(seq)||Number(seq)<=last)fail()
    last=Number(seq)
    const key=JSON.stringify([product,unit])
    const balance=stock.get(key)??{product,unit,quantity:0,value:0}
    const q=numeric(quantity)
    if(!(q>0))fail()
    if(reason==='carico'||reason==='rettifica+'){
      if(!(numeric(price)>=0))fail()
      balance.quantity+=q
      balance.value+=numeric(price)*q
    }else if(['scarico','reso','rettifica-'].includes(reason)){
      if(q>balance.quantity+1e-9||price!==''||balance.quantity<=0)fail()
      balance.value*=Math.max(0,1-q/balance.quantity)
      balance.quantity-=q
    }else fail()
    balance.quantity=Number(balance.quantity.toFixed(6))
    if(!balance.quantity)balance.value=0
    stock.set(key,balance)
  }
  return [...stock.values()].map(s=>({...s,average:s.quantity?Number((s.value/s.quantity).toFixed(6)):null,value:roundEur(s.value)}))
}
