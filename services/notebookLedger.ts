import type {MaterialLot} from './notebookMaterials'
import {remainingAmount} from './notebookMaterials'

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
  for(const lot of lots){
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
