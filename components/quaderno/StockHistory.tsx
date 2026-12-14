'use client'

import {saveLedger,reconcileStock,type StockEvent} from '@/services/notebookLedger'
import { useCallback, useState } from 'react'
import { planClient, PlanList } from './PlanList'
import { planPages } from '@/services/cultivationPlan'
import { control, secondary } from './FarmProfileForm'

type HistoricalLot = {
  id:string; product_name:string; lot_code:string|null; active_ingredient:string|null
  storage_location:string|null; unit:string; balance:number|null; history_complete:boolean
}

export function StockHistory({garden,today}:{garden:string;today:string}) {
  const [selection,setSelection]=useState<{date:string;revision:number}>()
  const [query,setQuery]=useState('')
  const [includeEmpty,setIncludeEmpty]=useState(false)
  const [issue,setIssue]=useState('')
  const load=useCallback(async()=>{
    if(!selection)return []
    const db=planClient()
    return await planPages(offset=>db.rpc('notebook_stock_as_of',{p_garden:garden,p_date:selection.date})
      .order('product_name').order('id').range(offset,offset+99)) as HistoricalLot[]
  },[garden,selection])
  return <section className="space-y-3 rounded-xl border p-4">
    <h4 className="font-semibold">Giacenza storica</h4>
    <p className="text-sm">Saldo a fine giornata, ricostruito dai movimenti registrati per lotto.</p>
    <form data-notebook-filters className="flex flex-wrap items-end gap-3" onSubmit={event=>{
      event.preventDefault()
      const date=String(new FormData(event.currentTarget).get('date')??'')
      if(date&&date<=today)setSelection(current=>({date,revision:(current?.revision??0)+1}))
    }}>
      <label>Data situazione magazzino<input className={control} type="date" required max={today}
        name="date" defaultValue={today}/></label>
      <button className={secondary}>Calcola giacenza alla data</button>
    </form>
    {selection&&<PlanList title={'Situazione al '+selection.date.split('-').reverse().join('/')} load={load}
      key={selection.revision} renderEmpty>{rows=>{
      const search=query.trim().toLocaleLowerCase('it')
      const visible=rows.filter(row=>(includeEmpty||row.balance!==0)&&
        [row.product_name,row.lot_code,row.active_ingredient,row.storage_location]
          .some(value=>value?.toLocaleLowerCase('it').includes(search)))
      return <>
        <label data-notebook-filters>Cerca prodotto, lotto, sostanza attiva o settore<input className={control}
          type="search" value={query} onChange={event=>setQuery(event.target.value)}/></label>
        <label data-notebook-filters className="flex gap-2"><input type="checkbox" checked={includeEmpty}
          onChange={event=>setIncludeEmpty(event.target.checked)}/> Includi giacenze storiche a zero</label>
        <button className={secondary} disabled={!visible.length} onClick={()=>saveLedger('saldi-'+selection.date,
          [['Data','ID','Prodotto','Lotto','Saldo','Unità','Storico completo'],...visible.map(r=>[selection.date,r.id,r.product_name,r.lot_code,r.history_complete?r.balance:null,r.unit,r.history_complete?'Sì':'No'])])}>Scarica saldi filtrati CSV</button>
        <button className={secondary} disabled={!visible.length} onClick={async()=>{
          setIssue('')
          try{
            const db=planClient()
            const events=await planPages(offset=>db.rpc('notebook_stock_detail',{p_garden:garden,p_date:selection.date})
              .order('day').order('origin').order('event').range(offset,offset+99)) as StockEvent[]
            saveLedger('quadratura-'+selection.date,reconcileStock(visible,events))
          }catch{setIssue('Impossibile verificare tutti i movimenti. Ripeti il calcolo.')}
        }}>Scarica quadratura per lotto</button>
        {issue&&<p role="alert">{issue}</p>}
        {visible.length?<ul className="divide-y">{visible.map(row=><li key={row.id} className="py-2">
          <strong>{row.product_name}</strong> · {row.lot_code||'Lotto non indicato'} ·
          {' '}{row.history_complete&&row.balance!==null
            ? row.balance.toLocaleString('it-IT',{maximumFractionDigits:8})+' '+row.unit
            : 'Saldo storico non ricostruibile'}
          {row.active_ingredient&&<p>{row.active_ingredient}</p>}
        </li>)}</ul>:<p>Nessun lotto corrisponde alla data e ai filtri selezionati.</p>}
      </>
    }}</PlanList>}
  </section>
}
