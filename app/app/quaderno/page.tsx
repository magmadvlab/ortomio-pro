'use client'

import { registrationStatus } from '@/services/qdcaCompliance'
import { TreatmentRevisions } from '@/components/quaderno/TreatmentRevisions'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { BookOpen, Download, Plus, RefreshCw } from 'lucide-react'
import { getSupabaseClient } from '@/config/supabase'
import { useStorage } from '@/packages/core/hooks/useStorage'
import { control, primary, secondary, registryError } from '@/components/quaderno/FarmProfileForm'
import { FarmResources } from '@/components/quaderno/FarmResources'
import { NotebookStock } from '@/components/quaderno/NotebookStock'
import { buildEntries, campaignView, harvestWarnings, kinds, loadNotebookData, type NotebookData, type NotebookEntry } from '@/services/campaignNotebookService'
import type { Garden, PhytoInventoryItemDB } from '@/types'

const tabs = ['Riepilogo','Appezzamenti e colture','Operazioni','Trattamenti','Concimazioni','Irrigazioni','Lavorazioni','Semine','Trapianti','Raccolte','Magazzino','Operatori','Macchinari','Controlli'] as const
const labels = ['Semine','Trapianti','Trattamenti','Concimazioni','Irrigazioni','Lavorazioni','Raccolte'] as const
const yearNow = () => Number(new Intl.DateTimeFormat('it-IT',{year:'numeric',timeZone:'Europe/Rome'}).format(new Date()))
const dateIt = (iso:string)=>iso.split('-').reverse().join('/')
const fieldNames:Record<string,string> = {
  void_reason:'Motivo annullamento',target_pest:'Avversità',dosage:'Dose',dosage_unit:'Unità',application_time:'Ora',area_treated:'Superficie (m²)',
  operator_name:'Operatore',license_number:'Patentino',equipment_name:'Macchina',equipment_serial:'Matricola',
  pre_harvest_interval_days:'Carenza (giorni)',product_lot_code:'Lotto',registration_number:'Autorizzazione',
  eppo_code:'EPPO',bbch_stage:'BBCH',inventory_used:'Scarico',inventory_unit:'Unità di magazzino',
  mixture_liters:'Miscela (L)',notes:'Note',method:'Metodo',application_method:'Metodo',area_m2:'Superficie (m²)',
  area_identification_method:'Identificazione area',surface_type:'Tipo di superficie',use_type:'Tipo di utilizzo',structure_ref:'N. deposito/serra',
  structure_volume_m3:'Volume struttura (m³)',structure_surface_m2:'Superficie struttura (m²)',seed_quantity:'Sementi trattate',seed_quantity_unit:'Unità sementi',seed_lot_code:'Lotto sementi',
  duration_minutes:'Durata (minuti)',plants_count:'Piante',variety:'Varietà',area_applied:'Superficie (m²)',
}
const delayLabel=(e:NotebookEntry)=>{
  if(e.kind!=='Trattamento') return ''
  const d=e.details
  const r=registrationStatus({treatmentDate:e.date,registeredAt:d.created_at?String(d.created_at):null,now:new Date().toISOString()})
  return r.status==='late'?`Registrato oltre 30 giorni (${r.days} giorni)`:r.status==='due_soon'?`Registrazione in scadenza: ${r.days} giorni su 30`:''
}
function Events({entries,refresh}:{entries:NotebookEntry[];refresh:()=>void}) {
  if (!entries.length) return <p className="py-6 text-sm text-gray-600">Nessuna registrazione con questi filtri.</p>
  return <ul className="divide-y divide-gray-200">{entries.map(e=><li key={[e.sourceTable,e.sourceId,e.kind].join(':')} className="py-4">
    <details><summary className="cursor-pointer break-words text-sm">
      <time dateTime={e.date} className="mr-3 tabular-nums text-gray-600">{dateIt(e.date)}</time>
      <span className="font-semibold text-teal-900">{e.kind}</span> · {[e.title!==e.kind?e.title:'',e.crop,e.parcel].filter(Boolean).join(' · ') || 'Dettagli'}
      {(!!e.warnings.length || !!delayLabel(e)) && <span className="ml-2 text-amber-800">Da verificare</span>}
    </summary>
    <dl className="my-3 grid grid-cols-2 gap-3 rounded-lg bg-gray-50 p-4 text-sm sm:grid-cols-3">
      {Object.entries(fieldNames).map(([key,title])=>e.details[key]!=null && e.details[key]!=='' && <div key={key} className="break-words"><dt className="text-gray-500">{title}</dt><dd>{String(e.details[key])}</dd></div>)}
      <div><dt className="text-gray-500">Appezzamento</dt><dd>{e.parcel || 'Non associato'}</dd></div>
    </dl>
    {delayLabel(e) && <p className="text-sm text-amber-900">{delayLabel(e)}</p>}
    {e.warnings.length>0 && <p className="text-sm text-amber-900">Da verificare · {e.warnings.join(' · ')}</p>}
    {e.kind==='Trattamento' && <TreatmentRevisions entry={e} refresh={refresh}/>}
    </details>
  </li>)}</ul>
}

export default function NotebookPage() {
  const {storageProvider:storage,isInitialized}=useStorage()
  const [gardens,setGardens]=useState<Garden[]>([])
  const [garden,setGarden]=useState('')
  const [year,setYear]=useState(yearNow)
  const [parcel,setParcel]=useState('')
  const [tab,setTab]=useState<typeof tabs[number]>('Riepilogo')
  const [data,setData]=useState<NotebookData>()
  const [inventory,setInventory]=useState<PhytoInventoryItemDB[]>([])
  const [error,setError]=useState('')
  const [revision,setRevision]=useState(0)
  const refresh=()=>setRevision(r=>r+1)
  useEffect(()=>{
    if(!isInitialized || storage.persistenceKind!=='cloud') return
    let current=true
    setError('')
    setData(undefined)
    const load=async()=>{
      const db=getSupabaseClient()
      if(!db) throw new Error('Connessione non disponibile.')
      const list=await storage.getGardens()
      if(!current)return
      setGardens(list)
      if(!list.length){setGarden('');setData({});return}
      if(!list.some(g=>g.id===garden)){setGarden(list[0].id);setParcel('');return}
      const [records,items]=await Promise.all([loadNotebookData(db,garden),storage.getPhytoInventory(garden)])
      if(current){setData(records);setInventory(items)}
    }
    load().catch(e=>{if(current)setError(registryError(e))})
    return ()=>{current=false}
  },[storage,isInitialized,garden,revision])
  const all=useMemo(()=>buildEntries(data??{},true),[data])
  const entries=useMemo(()=>all.filter(e=>!e.details.voided_at),[all])
  const voided=campaignView(all,year,parcel).filter(e=>e.details.voided_at)
  const filtered=useMemo(()=>campaignView(entries,year,parcel),[entries,year,parcel])
  const warnings=useMemo(()=>harvestWarnings(entries,year,parcel),[entries,year,parcel])
  const issues=filtered.filter(e=>e.warnings.length)
  const parcels=new Map((data?.farm_parcels??[]).map(p=>[String(p.id),String(p.name)]))
  for(const entry of all) if(entry.parcelId && !parcels.has(entry.parcelId)) parcels.set(entry.parcelId,entry.parcel)
  const years=[...new Set([yearNow(),year,yearNow()-1,yearNow()+1,...all.map(e=>Number(e.date.slice(0,4)))])].sort((a,b)=>b-a)
  const activeKind=kinds[labels.findIndex(l=>l===tab)]
  const isRegistry=['Magazzino','Operatori','Macchinari'].includes(tab)
  return <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 text-gray-900 sm:px-7">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight"><BookOpen aria-hidden className="shrink-0 text-teal-800"/>Quaderno di campagna</h1>
      <div className="flex flex-wrap gap-2">
        <Link href="/app/nutrition" className={primary+' inline-flex items-center gap-1'}><Plus size={16}/>Trattamento</Link>
        <Link href={'/app/export?dataset=campaign_notebook&garden_id='+garden+'&year='+year} className={secondary+' inline-flex items-center gap-1'}><Download size={16}/>Esporta</Link>
        <Link href="/docs/manual/47-quaderno-campagna" className={secondary+' inline-flex items-center gap-1'}><BookOpen size={16} aria-hidden/>Guida</Link>
        <button className={secondary} aria-label="Aggiorna quaderno" onClick={refresh}><RefreshCw size={16}/></button>
      </div>
    </header>
    {isInitialized && storage.persistenceKind!=='cloud' ? <p>Accedi al tuo account cloud per usare il quaderno.</p> :
    error ? <p role="alert">{error} <button className={secondary} onClick={refresh}>Riprova</button></p> :
    !data ? <p role="status">Caricamento del quaderno…</p> :
    !gardens.length ? <Link className="underline" href="/app/settings?section=gardens">Crea il tuo primo orto</Link> :
    <>
      <div className="grid gap-3 text-sm font-medium sm:grid-cols-3">
        <label className="min-w-0">Orto<select className={control} value={garden} onChange={e=>{setData(undefined);setGarden(e.target.value);setParcel('')}}>{gardens.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
        {!isRegistry && <><label>Campagna<select className={control} value={year} onChange={e=>setYear(Number(e.target.value))}>{years.map(y=><option key={y}>{y}</option>)}</select></label>
        <label className="min-w-0">Appezzamento<select className={control} value={parcel} onChange={e=>setParcel(e.target.value)}><option value="">Tutti</option>{[...parcels].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label></>}
      </div>
      <nav aria-label="Sezioni del quaderno" className="flex flex-wrap gap-1 border-b pb-3">{tabs.map(t=><button key={t} aria-current={tab===t?'page':undefined} className={'rounded-md px-3 py-2 text-sm font-medium '+(tab===t?'bg-teal-900 text-white':'text-gray-700 hover:bg-gray-200')} onClick={()=>setTab(t)}>{t}{t==='Controlli' && issues.length+warnings.length>0 ? ' ('+(issues.length+warnings.length)+')':''}</button>)}</nav>
      {tab==='Riepilogo' && <section>
        <h2 className="mb-3 text-lg font-semibold">{filtered.length} operazioni nel {year}</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{kinds.map((kind,i)=><button className="rounded-xl border border-gray-200 bg-white p-3 text-left hover:border-teal-600" key={kind} onClick={()=>setTab(labels[i])}>
          <span className="block text-sm text-gray-600">{labels[i]}</span><strong className="text-2xl tabular-nums">{filtered.filter(e=>e.kind===kind).length}</strong>
        </button>)}
        <button className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-left text-amber-950" onClick={()=>setTab('Controlli')}><span className="block text-sm">Da verificare</span><strong className="text-2xl">{issues.length+warnings.length}</strong></button></div>
      </section>}
      <section className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
        {tab==='Appezzamenti e colture' ? <>
          <Link className="font-medium text-teal-800 underline" href="/app/settings?section=farm">Gestisci aziende e appezzamenti</Link>
          {[...parcels].filter(([id])=>!parcel||parcel===id).map(([id,name])=>{
            const ops=filtered.filter(e=>e.parcelId===id)
            return <div key={id} className="border-b py-4"><strong>{name}</strong> · {ops.length} operazioni<p className="text-sm">{[...new Set(ops.map(e=>e.crop).filter(Boolean))].join(', ') || 'Nessuna coltura registrata'}</p></div>
          })}
        </> : tab==='Operatori'||tab==='Macchinari' ? <FarmResources key={tab} kind={tab==='Operatori'?'farm_operators':'farm_equipment'}/> :
        tab==='Magazzino' ? <NotebookStock gardenId={garden} items={inventory} refresh={refresh}/> :
        tab==='Controlli' ? <>
          <h2 className="font-semibold">Intervalli di carenza da verificare</h2>
          <p className="my-2 text-sm text-gray-600">Confronto fra raccolte e trattamenti con intervallo registrato e posizione comune. Verifica la coltura interessata e i dati in etichetta.</p>
          {!warnings.length && <p className="text-sm">Nessuna sovrapposizione rilevata nei dati confrontabili.</p>}
          {warnings.map(({harvest,treatment,days,interval})=><p className="my-2 rounded-lg bg-amber-50 p-3 text-sm" key={harvest.sourceId+treatment.sourceId}>{harvest.crop} · {dateIt(harvest.date)} · {days} giorni dal trattamento con {treatment.title} del {dateIt(treatment.date)}. Intervallo registrato di {interval} giorni.</p>)}
          <h2 className="mt-6 font-semibold">Registrazioni da verificare ({issues.length})</h2><Events refresh={refresh} entries={issues}/>
        </> : <>
          <h2 className="font-semibold">{tab==='Riepilogo'?'Ultime operazioni':tab}</h2>
          <Events refresh={refresh} entries={(activeKind ? filtered.filter(e=>e.kind===activeKind) : tab==='Riepilogo' ? filtered.slice(-6) : filtered).slice().reverse()}/>
          {tab==='Trattamenti' && !!voided.length && <details className="mt-4"><summary className="cursor-pointer">Annullati ({voided.length})</summary><Events refresh={refresh} entries={voided}/></details>}
        </>}
      </section>
    </>}
  </div>
}
