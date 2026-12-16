'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useStorage } from '@/packages/core/hooks/useStorage'
import type { Garden, PhytoInventoryItemDB } from '@/types'
import { readNotebookSettings, type NotebookSettings } from '@/services/notebookSettings'
import { currentStockQuantity, visibleLots } from '@/services/notebookStock'
import { notebookHref } from '@/services/workspaceNavigation'
import { advancedNutritionService } from '@/services/advancedNutritionService'
import { planClient } from '@/components/quaderno/PlanList'
import { useRegistrationDay } from '@/components/quaderno/useRegistrationDay'
import { StockReceipt } from '@/components/quaderno/StockReceipt'
import { StockLedger, WithdrawStock } from '@/components/quaderno/StockMovements'
import { StockHistory } from '@/components/quaderno/StockHistory'
import { FertilizerStock } from '@/components/quaderno/FertilizerStock'
import { control, secondary } from '@/components/quaderno/FarmProfileForm'

const tabs = ['Giacenze', 'Carico merce', 'Scarico manuale', 'Movimenti', 'Giacenza storica', 'Fertilizzanti'] as const
type Tab = typeof tabs[number]

function exportLots(lots: PhytoInventoryItemDB[]) {
  const rows = [
    ['Prodotto', 'Lotto', 'Quantità', 'Unità', 'Scadenza'],
    ...lots.map(item => [item.product_name, item.lot_code ?? '', String(item.quantity).replace('.', ','),
      item.quantity_unit ?? item.unit, item.expiry_date ?? '']),
  ]
  const cell = (value: string) => '"' + (/^\s*[=+@-]/.test(value) ? "'" : '') + value.replaceAll('"', '""') + '"'
  const csv = rows.map(row => row.map(cell).join(';')).join('\r\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], {type:'text/csv;charset=utf-8'}))
  link.download = 'giacenze-agrofarmaci.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export default function InventoryManager({garden}: {garden: Garden}) {
  const { storageProvider } = useStorage()
  const today = useRegistrationDay()
  const [year,setYear] = useState(Number(today.slice(0,4)))
  const [tab,setTab] = useState<Tab>('Giacenze')
  const [query,setQuery] = useState('')
  const [empty,setEmpty] = useState(false)
  const [revision,refresh] = useState(0)
  const [notice,setNotice] = useState('')
  const [failed,setFailed] = useState(false)
  const [data,setData] = useState<{lots: PhytoInventoryItemDB[], settings: NotebookSettings}>()
  useEffect(() => {
    let current = true
    setFailed(false)
    setData(undefined)
    async function read() {
      const [lots,settings] = await Promise.all([
        storageProvider.getPhytoInventory(garden.id),
        readNotebookSettings(planClient(),garden.id),
      ])
      if (current) setData({lots,settings})
    }
    void read().catch(() => { if (current) setFailed(true) })
    return () => { current = false }
  },[garden.id,storageProvider,revision])

  function saved(date: string) {
    setYear(Number(date.slice(0,4)))
    setNotice('Movimento registrato nel Quaderno.')
    setQuery('')
    setTab('Movimenti')
    refresh(n=>n+1)
  }

  if (failed) return <p role="alert">{notice} Inventario non disponibile. <button className={secondary} onClick={()=>refresh(n=>n+1)}>Riprova</button></p>
  if (!data) return <p role="status">Lettura delle giacenze…</p>
  const {stock_management_enabled: enabled, stock_residue_threshold: threshold} = data.settings
  const lots = visibleLots(data.lots.map(row=>({...row,quantity:currentStockQuantity(row.quantity,threshold)})),query,empty)
  return <section className="space-y-5 rounded-xl border bg-white p-5">
    <h2 className="text-xl font-semibold">Inventario · {garden.name}</h2>
    <p>Agrofarmaci e fertilizzanti condividono i registri del Quaderno. Registra gli impieghi nei trattamenti per evitare doppi scarichi.</p>
    {!enabled && <p role="status">Gestione magazzino disattivata. Puoi consultare lo storico.</p>}
    {notice && <p role="status" className="text-green-800">{notice}</p>}
    <nav aria-label="Inventario" className="flex flex-wrap gap-2">
      {tabs.map(name=><button key={name} disabled={!enabled && (name==='Carico merce'||name==='Scarico manuale')}
        aria-pressed={tab===name} className={secondary+' aria-pressed:bg-green-100 disabled:opacity-50'}
        onClick={()=>{setNotice('');setTab(name)}}>{name}</button>)}
    </nav>
    {tab==='Giacenze' && <>
      <div className="flex flex-wrap items-center gap-3">
        <input type="search" className={control} aria-label="Cerca prodotto o lotto" placeholder="Cerca prodotto o lotto" value={query} onChange={e=>setQuery(e.target.value)}/>
        <label><input type="checkbox" checked={empty} onChange={e=>setEmpty(e.target.checked)}/> Includi esauriti</label>
        <button type="button" className={secondary} disabled={!lots.length} onClick={()=>exportLots(lots)}>Esporta CSV</button>
      </div>
      {threshold>0 && <p>Soglia per lotto applicata in visualizzazione: {threshold}</p>}
      <ul className="divide-y">{lots.map(item=><li key={item.id} className="flex flex-wrap justify-between gap-2 py-3">
        <span>{item.product_name} · Lotto {item.lot_code || 'non indicato'} {item.expiry_date && '· Scadenza '+item.expiry_date}</span>
        <strong>{Number(item.quantity).toLocaleString('it-IT',{maximumSignificantDigits:15})} {item.quantity_unit ?? item.unit}</strong>
      </li>)}</ul>
      {!lots.length && <p>Nessun lotto di agrofarmaci per questi filtri.</p>}
    </>}
    {enabled && tab==='Carico merce' && <StockReceipt gardenId={garden.id} onSaved={saved}/>}
    {enabled && tab==='Scarico manuale' && <WithdrawStock garden={garden.id} items={data.lots} today={today} onSaved={saved}/>}
    {(tab==='Movimenti'||tab==='Fertilizzanti') && <label>Anno <input className={control} type="number" min={1900} max={2100} value={year||''} onChange={e=>setYear(Number(e.target.value))}/></label>}
    {tab==='Movimenti' && year>=1900 && year<=2100 && <div key={year} className="space-y-4">
      <h3>Carichi</h3><StockLedger garden={garden.id} period={{from:year+"-01-01",to:year+"-12-31"}} year={year} receipts/>
      <h3>Scarichi manuali</h3><StockLedger garden={garden.id} period={{from:year+"-01-01",to:year+"-12-31"}} year={year} receipts={false}/>
    </div>}
    {tab==='Giacenza storica' && <StockHistory garden={garden.id} today={today}/>}
    {tab==='Fertilizzanti' && <FertilizerStock enabled={enabled} threshold={threshold} garden={garden.id} today={today} period={{from:year+"-01-01",to:year+"-12-31"}} year={year}/>}
    <div className="flex flex-wrap gap-4 text-green-800 underline">
      <Link href={notebookHref({garden:garden.id,tab:'Magazzino',detail:'stampa'})}>Stampa giacenze</Link>
      <Link href={notebookHref({garden:garden.id,tab:'Magazzino',detail:'scadenze'})}>Revoche e scadenze</Link>
      <Link href={notebookHref({garden:garden.id,tab:'Controlli'})}>Verifica registri</Link>
      <Link href={notebookHref({garden:garden.id,tab:'Trattamenti' })}>Trattamenti</Link>
      <Link href={notebookHref({garden:garden.id,tab:'Concimazioni'})}>Fertilizzazioni</Link>
    </div>
    <PreviousInventory garden={garden.id}/>
  </section>
}

function PreviousInventory({garden}: {garden:string}) {
  const [rows,setRows] = useState<string[]>([])
  useEffect(()=>{
    let current=true
    Promise.all([advancedNutritionService.getProductInventory(garden),advancedNutritionService.getStockMovements(garden)])
      .then(([items,moves])=>{
        if(current) setRows([
          ...items.map(i=>i.productName+' · '+i.currentStock+' '+i.stockUnit),
          ...moves.map(m=>[m.date,items.find(i=>i.productId===m.productId)?.productName||m.productId,m.movementType,m.quantity,m.unit,m.notes].join(' ')),
        ])
      }).catch(()=>{if(current)setRows(['Archivio precedente non disponibile.'])})
    return ()=>{current=false}
  },[garden])
  return rows.length ? <details><summary>Archivio precedente · escluso dai saldi del Quaderno</summary>
    {rows.map((row,i)=><p key={i}>{row}</p>)}</details> : null
}
