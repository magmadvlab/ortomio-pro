import type {MaterialLot} from './notebookMaterials'
import {remainingAmount,materialUnits,checkUnitAmount} from './notebookMaterials'

type Cell=string|number|null|undefined
export function ledgerCsv(rows:Cell[][]){
  return '\uFEFF'+rows.map(row=>row.map(value=>{
    if(typeof value==='number')return Number.isFinite(value)?String(value).replace('.',','):''
    const text=String(value??'')
    return '"'+(/^[\s\u0000-\u001f]*[=+@-]/.test(text)?"'":'')+text.replaceAll('"','""')+'"'
  }).join(';')).join('\r\n')
}
export function saveLedger(file:string,rows:Cell[][]){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([ledgerCsv(rows)],{type:'text/csv;charset=utf-8'}))
  link.download=file+'.csv'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
export function materialLedger(lots:MaterialLot[]){
  const rows:Cell[][]=[['ID lotto','Prodotto','Lotto','Data','ID movimento','Causale','Entrata','Uscita','Saldo progressivo','Unità']]
  if(new Set(lots.map(l=>l.id)).size!==lots.length)throw Error('Lotto duplicato')
  for(const lot of lots){
    if(!materialUnits(lot.category).includes(lot.unit)||new Set(lot.exits.map(e=>e.id)).size!==lot.exits.length||
      lot.exits.some(e=>e.date<lot.date))throw Error('Movimenti incoerenti')
    for(const n of [lot.amount,...lot.exits.map(e=>e.amount)]){
      if(!Number.isSafeInteger(n)||n<=0)throw Error('Quantità non valida')
      checkUnitAmount(lot.unit,n)
    }
    let balance=lot.amount
    rows.push([lot.id,lot.product,lot.code,lot.date,lot.id,'Carico',balance/1000,0,balance/1000,lot.unit])
    for(const exit of [...lot.exits].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id))){
      balance-=exit.amount
      rows.push([lot.id,lot.product,lot.code,exit.date,exit.id,exit.reason,0,exit.amount/1000,balance/1000,lot.unit])
    }
    if(balance!==remainingAmount(lot)||balance<0)throw Error('Movimenti non riconciliati')
  }
  return rows
}


export type StockEvent={lot:string;day:string;origin:string;event:string;reason:string;unit:string;delta:number}
export function reconcileStock(lots:{id:string;product_name:string;lot_code:string|null;unit:string;balance:number|null;history_complete:boolean}[],events:StockEvent[]){
 const rows:Cell[][]=[['ID lotto','Prodotto','Lotto','Data','Origine','ID','Causale','Unità','Movimento','Saldo alla data','Riscontro']]
 for(const lot of lots){
  const movements=events.filter(m=>m.lot===lot.id)
  const ids=new Set(movements.map(m=>m.origin+'/'+m.event))
  const ok=lot.history_complete&&lot.balance!==null&&movements.length>0&&ids.size===movements.length&&
    movements.every(m=>m.unit===lot.unit&&Number.isFinite(m.delta))&&Math.abs(movements.reduce((s,m)=>s+m.delta,0)-lot.balance)<1e-8
  for(const m of movements)rows.push([lot.id,lot.product_name,lot.lot_code,m.day,m.origin,m.event,m.reason,m.unit,m.delta,null,''])
  rows.push([lot.id,lot.product_name,lot.lot_code,null,null,null,'Saldo',lot.unit,null,lot.balance,ok?'Quadrato':'Da verificare'])
 }
 return rows
}
