'use client'

import Link from 'next/link'
import { useState, useEffect, useRef, type FormEvent } from 'react'
import { useAuth } from '@/packages/core/hooks/useAuth'
import type { PlanContext } from '@/services/cultivationPlan'
import { entryKey, notebookHref } from '@/services/workspaceNavigation'
import { deliverySites, productionCycleKey, type ProductionCycle as Cycle } from '@/services/productionCycleRegister'
import { loadAutomaticUnitCodes, loadDeliverySites, loadProductionCycles, saveProductionCycles } from '@/services/productionCycleStorage'
import {sraChoices,ecoChoices,noSra,noEco} from '@/services/notebookPacControl'
import { earliestCycleHarvest } from '@/services/productionCycleHarvest'
import { matchesNotebookParcel, type NotebookEntry } from '@/services/campaignNotebookService'
import { eppoCrops } from '@/data/eppoCrops'
import { directoryRows, type DirectoryRow } from '@/services/notebookDirectory'
import { planClient } from './PlanList'
import { control, primary, secondary } from './FarmProfileForm'

const groups = [
  ['Descrizione', [['name','Nome dell’unità produttiva'],['code','Codice identificativo'],['declarativeParcel','Parcella dichiarativa'],['crop','Coltura'],['variety','Varietà / Clone'],['status','Stato produttivo'],['structures','Strutture a supporto']]],
  ['Periodo di coltivazione', [['start','Inizio coltivazione'],['planting','Impianto'],['end','Fine coltivazione']]],
  ['Ciclo produttivo', [['flowerStart','Inizio fioritura'],['flowerEnd','Fine fioritura'],['harvest','Prima raccolta prevista']]],
  ['Protocolli e destinazione', [['region','Regione di riferimento'],['nitrates','Zona nitrati'],['natura','Classificazione Natura 2000'],['destination','Sede di conferimento (vuoto per autoconsumo / vendita diretta)']]],
] as const
const choices:Record<string,string[]> = {
  status:['in produzione','non in produzione'],
  structures:['Nessuna','Sostegni','Reti di protezione'],
  region:['Abruzzo','Basilicata','Calabria','Campania','Emilia-Romagna','Friuli Venezia Giulia','Lazio','Liguria','Lombardia','Marche','Molise','Piemonte','Puglia','Sardegna','Sicilia','Toscana','Trentino-Alto Adige','Umbria','Valle d’Aosta','Veneto'],
  nitrates:['ZO - Zona Ordinaria','ZVN - Zona vulnerabile ai nitrati'],
  natura:['ZSC','ZPS','ZSC e ZPS'],
}
const cropNames=[...new Set(Object.values(eppoCrops).flat())].sort((a,b)=>a.localeCompare(b,'it'))
type Variation={date:string;description:string}
const flags = [
  ...sraChoices, noSra, ...ecoChoices, noEco, 'Zona vulnerabile ai prodotti fitosanitari',
  'Area di interesse ecologico (EFA)', 'RAMSAR', 'Direttiva Habitat', 'Direttiva nitrati', 'Gestione Natura 2000',
]
export function ProductionUnitCycles({location,data,readOnly,farmHref,entries}: PlanContext & {readOnly:boolean;farmHref:string;entries:NotebookEntry[]}) {
  const {user}=useAuth()
  const key=user?.id && productionCycleKey(user.id,location.garden)
  const [registry,setRegistry]=useState<{key:string;cycles:Cycle[];sites:string[];automatic:boolean}>()
  const [loadError,setLoadError]=useState('')
  const [revision,setRevision]=useState(0)
  const cycles=registry?.key===key?registry?.cycles??[]:[]
  const draftId=useRef('')
  const saving=useRef(false)
  const [busy,setBusy]=useState(false)
  const [showRequested,setShowRequested]=useState(true)
  const [mode,setMode]=useState<'list'|'new'|'edit'|'bulk'>('list')
  const [editing,setEditing]=useState<Cycle>()
  const [filters,setFilters]=useState<Record<string,string>>({})
  const [selected,setSelected]=useState<string[]>([])
  const [estates,setEstates]=useState<DirectoryRow[]>([])
  const [estateError,setEstateError]=useState(false)
  const [activeFlags,setActiveFlags]=useState<string[]>([])
  const [variations,setVariations]=useState<Variation[]>([])
  const [newDestination,setNewDestination]=useState(false)
  const [area,setArea]=useState('')
  const [error,setError]=useState('')
  const parcels=data.farm_parcels??[]
  useEffect(()=>{
    let active=true
    setEstates([])
    setEstateError(false)
    Promise.resolve().then(()=>directoryRows(planClient(),location.garden,'farm_estates'))
      .then(rows=>{if(active)setEstates(rows)},()=>{if(active)setEstateError(true)})
    return ()=>{active=false}
  },[location.garden])
  useEffect(()=>{
    if(!key)return
    let active=true
    setLoadError('')
    async function load(){
      const garden=location.garden
      const [cycles,sites,automatic]=await Promise.all([loadProductionCycles(garden),loadDeliverySites(garden),loadAutomaticUnitCodes(garden)])
      if(active&&key)setRegistry({key,cycles,sites,automatic})
    }
    void load().catch(cause=>{if(active)setLoadError(cause instanceof Error?cause.message:'Lettura non riuscita.')})
    return ()=>{active=false}
  },[key,location.garden,readOnly,revision])
  const writable=!readOnly && !!key && registry?.key===key && !loadError
  const requested=showRequested?location.detail.split(':')[1]:undefined
  const sites=deliverySites(cycles,registry?.key===key?registry?.sites??[]:[])
  const filterYear=filters.year ?? String(location.year)
  const visible=cycles.filter(c=> (!requested||c.id===requested) && (!location.parcel||c.parcel===location.parcel) &&
    (!filterYear||String(c.year)===filterYear) &&
    (!filters.query||[c.fields.name,c.fields.code].some(value=>value?.toLocaleLowerCase('it').includes(filters.query.toLocaleLowerCase('it')))) &&
    (!filters.crop||c.fields.crop===filters.crop) &&
    (!filters.variety||c.fields.variety?.toLocaleLowerCase('it').includes(filters.variety.toLocaleLowerCase('it'))) &&
    (!filters.confirmed||c.fields.confirmed===filters.confirmed) &&
    (!filters.harvest||!!c.fields.harvest) &&
    (!filters.from||c.fields.end>=filters.from) && (!filters.until||c.fields.start<=filters.until))

  function open(next:typeof mode, cycle?:Cycle) {
    if(next==='new')draftId.current=crypto.randomUUID()
    setShowRequested(false)
    setActiveFlags(cycle?.flags??[])
    setVariations(cycle?.protocolChanges??[])
    setNewDestination(false)
    setEditing(cycle);setArea(cycle?String(cycle.area):'');setSelected([]);setError('');setMode(next)
  }

  async function persist(update:(current:Cycle[])=>Cycle[]) {
    if(!writable||!key||saving.current)return
    saving.current=true
    setBusy(true)
    setError('')
    try {
      const garden=location.garden
      const current=registry?.cycles??[]
      const originals=new Map(current.map(cycle=>[cycle.id,cycle]))
      await saveProductionCycles(garden,update(current).filter(cycle=>originals.get(cycle.id)!==cycle))
      const [cycles,sites,automatic]=await Promise.all([loadProductionCycles(garden),loadDeliverySites(garden),loadAutomaticUnitCodes(garden)])
      setRegistry({key,cycles,sites,automatic})
      open('list')
    } catch(cause) {setRevision(n=>n+1);setError(cause instanceof Error?cause.message:'Salvataggio non riuscito.')}
    finally {saving.current=false;setBusy(false)}
  }

  function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    const field=(name:string)=>String(form.get(name)??'').trim()
    const parcel=field('parcel')
    const plot=parcels.find(row=>row.id===parcel)
    const hectares=Number(area)
    const fields=Object.fromEntries(groups.flatMap(([,items])=>items.map(([name])=>[name,field(name)])))
    Object.assign(fields,{type:field('type'),confirmed:field('confirmed'),protocol:field('protocol'),variations:editing?.fields.variations??'',estate:field('estate'),destination:field('destination')})
    fields.additionalSra=[...new Set(field('additionalSra').toUpperCase().split(/[,;\s]+/).filter(Boolean))].join(', ')
    if(fields.additionalSra && (activeFlags.includes(noSra)||fields.additionalSra.split(', ').some(code=>!/^SRA\d{2}$/.test(code)||sraChoices.some(flag=>flag.startsWith(code+' '))))){
      setError('Verifica i codici SRA aggiuntivi. Usa le caselle per le misure già elencate.');return
    }
    const ordered=(dates:string[])=>dates.filter(Boolean).every((date,index,values)=>index===0||values[index-1]<=date)
    if(!plot||!fields.name||!fields.crop||!Number.isFinite(hectares)||hectares<=0||
      (typeof plot.area_ha==='number'&&hectares>plot.area_ha)) {
      setError('Verifica appezzamento, coltura e superficie coltivata.');return
    }
    if(!fields.start||!fields.end||!ordered([fields.start,fields.planting,fields.end])||
      !ordered([fields.start,fields.flowerStart,fields.flowerEnd,fields.harvest,fields.end])) {
      setError('Verifica l’ordine delle date e mantienile nel periodo di coltivazione.');return
    }
    if(variations.some(change=>!change.date||!change.description.trim()||change.date<fields.start||change.date>fields.end)) {
      setError('Completa le variazioni di protocollo con una data nel periodo di coltivazione e una descrizione.');return
    }
    const cycle={revision:editing?.revision??0,id:editing?.id??draftId.current,parcel,year:editing?.year??location.year,
      area:hectares,fields,flags:activeFlags,protocolChanges:variations}
    void persist(current=>[...current.filter(row=>row.id!==cycle.id),cycle])
  }

  return <section className="space-y-4">
    <nav aria-label="Gestione unità produttive" className="flex flex-wrap gap-2">
      <button type="button" className={secondary} onClick={()=>open('list')}>Elenco</button>
      {writable&&<><button type="button" className={primary} onClick={()=>open('new')}>Nuova unità produttiva</button>
      <button type="button" className={secondary} onClick={()=>open('bulk')}>Modifica più unità produttive</button></>}
    </nav>
    <p>La prima data utile considera i trattamenti registrati sullo stesso appezzamento nel periodo del ciclo.</p>
    <p>Registro dei cicli condiviso. Ogni ciclo è associato a un appezzamento.</p>
    {!readOnly&&<Link className="underline" href={farmHref}>Gestisci appezzamenti e dati catastali</Link>}
    {loadError&&<p role="alert">{loadError} <button type="button" onClick={()=>setRevision(value=>value+1)}>Riprova</button></p>}
    {key&&registry?.key!==key&&!loadError&&<p role="status">Caricamento delle unità produttive…</p>}
    {error&&<p role="alert">{error}</p>}
    {writable&&(mode==='new'||mode==='edit') ? <form onSubmit={save} className="space-y-4" key={editing?.id??'new'}>
      <label>Appezzamento<select name="parcel" className={control} required defaultValue={editing?.parcel??location.parcel}>
        <option value="">Seleziona appezzamento</option>
        {parcels.map(plot=><option key={String(plot.id)} value={String(plot.id)}>{plot.name}{plot.estate_id?' · Podere associato':''}</option>)}
      </select></label>
      {groups.map(([title,items],group)=><fieldset key={title} className="grid gap-3 sm:grid-cols-2">
        <legend className="font-semibold">{title}</legend>
        {items.map(([name,label])=><label key={name}>{label}{name==='code' ? <input className={control} name={name} defaultValue={editing?.fields.code}
          readOnly={!!editing?.fields.code || registry?.automatic} required={!registry?.automatic} maxLength={200}
          placeholder={registry?.automatic?'Assegnato al salvataggio':undefined}/> : choices[name] ? <select className={control} name={name}
          disabled={(name==='nitrates'&&!activeFlags.includes('Direttiva nitrati'))||(name==='natura'&&!activeFlags.includes('Gestione Natura 2000'))}
          defaultValue={editing?.fields[name]??(name==='status'?'in produzione':'')}>
          <option value="">Non indicato</option>
          {[...new Set([...choices[name],editing?.fields[name]].filter(Boolean))].map(value=><option key={value}>{value}</option>)}
        </select> : name==='destination' ? <>
          <select className={control} name={newDestination?undefined:'destination'} defaultValue={editing?.fields.destination??''}>
            <option value="">Autoconsumo / vendita diretta</option>
            {sites.map(value=><option key={value}>{value}</option>)}
          </select>
          <button type="button" className="block underline" onClick={()=>setNewDestination(value=>!value)}>
            {newDestination?'Scegli una sede esistente':'Aggiungi sede di conferimento locale'}
          </button>
          {newDestination&&<input aria-label="Nome della nuova sede" className={control} name="destination" required maxLength={200}/>}
        </> : <input className={control} name={name} list={name==='crop'?'production-crop-options':undefined}
          type={group===1||group===2?'date':'text'} maxLength={200} required={['name','crop','start','end'].includes(name)}
          defaultValue={editing?.fields[name]}/>}</label>)}
      </fieldset>)}
      <datalist id="production-crop-options">{cropNames.map(crop=><option key={crop} value={crop}/>)}</datalist>
      <label>Isola aziendale / Podere<select className={control} name="estate" defaultValue={editing?.fields.estate??''}>
        <option value="">Usa l’associazione dell’appezzamento</option>
        {estates.map(estate=><option key={estate.id} value={estate.id}>{estate.name}</option>)}
        {editing?.fields.estate&&!estates.some(estate=>estate.id===editing.fields.estate)&&
          <option value={editing.fields.estate}>Podere già registrato</option>}
      </select></label>
      {estateError&&<p role="status">L’elenco dei poderi non è disponibile. Verifica lo schema delle anagrafiche.</p>}
      <label>Tipo di coltivazione<select name="type" className={control} defaultValue={editing?.fields.type??'Pieno campo'}>
        <option>Pieno campo</option><option>Serra/Tunnel</option></select></label>
      <label>Da confermare<select className={control} name="confirmed" defaultValue={editing?.fields.confirmed??'no'}><option value="no">No</option><option value="yes">Sì</option></select></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Superficie coltivata (ha)<input className={control} type="number" step="any" min="0" required value={area} onChange={event=>setArea(event.target.value)}/></label>
        <label>Superficie coltivata (m²)<input className={control} type="number" step="any" min="0" value={area?Number((Number(area)*10000).toFixed(6)):''} onChange={event=>setArea(event.target.value?String(Number(event.target.value)/10000):'')}/></label>
      </div>
      <label>Metodo di difesa<select className={control} name="protocol" defaultValue={editing?.fields.protocol??''}>
        <option value="">Non indicato</option><option>Difesa integrata obbligatoria</option><option>Difesa integrata volontaria</option></select></label>
      <fieldset className="space-y-2">
        <legend className="font-semibold">Variazioni del protocollo</legend>
        {editing?.fields.variations&&<p>Nota precedente · {editing.fields.variations}</p>}
        {variations.map((change,index)=><div key={index} className="grid gap-2 sm:grid-cols-3">
          <label>Data<input type="date" className={control} required value={change.date} onChange={event=>{
            const date=event.target.value;setVariations(items=>items.map((item,i)=>i===index?{...item,date}:item))
          }}/></label>
          <label>Descrizione<input className={control} required maxLength={500} value={change.description} onChange={event=>{
            const description=event.target.value;setVariations(items=>items.map((item,i)=>i===index?{...item,description}:item))
          }}/></label>
          <button type="button" className={secondary} onClick={()=>setVariations(items=>items.filter((_,i)=>i!==index))}>Rimuovi variazione</button>
        </div>)}
        <button type="button" className={secondary} onClick={()=>setVariations(items=>[...items,{date:'',description:''}])}>Nuova variazione</button>
      </fieldset>
      <fieldset className="grid gap-2"><legend className="font-semibold">Impegni PAC e vincoli territoriali dichiarati</legend>
        {flags.map(flag=><label key={flag}><input name="flag" value={flag} type="checkbox" checked={activeFlags.includes(flag)} onChange={event=>{const checked=event.target.checked;setActiveFlags(previous=>{
          if(!checked)return previous.filter(value=>value!==flag)
          const remove=flag===noSra?sraChoices:flag===noEco?ecoChoices:sraChoices.includes(flag)?[noSra]:ecoChoices.includes(flag)?[noEco]:[]
          return [...previous.filter(value=>!remove.includes(value)),flag]
        })}}/> {flag}</label>)}
        <label>Altri codici SRA dichiarati (es. SRA03, SRA08)<input className={control} name="additionalSra"
          defaultValue={editing?.fields.additionalSra??''} maxLength={180}/></label>
      </fieldset>
      <button className={primary} disabled={busy}>Salva unità produttiva</button>
    </form>:<>
      {writable && <p className="text-sm">{cycles.length
        ? 'Per modificare la coltura, apri il nome dell’unità produttiva nella tabella.'
        : 'Per indicare la prima coltura, scegli «Nuova unità produttiva» e compila il campo «Coltura».'}</p>}
      <form data-notebook-filters className="flex flex-wrap items-end gap-3" onSubmit={event=>{
        event.preventDefault();setFilters(Object.fromEntries(Array.from(new FormData(event.currentTarget),([name,value])=>[name,String(value).trim()])))
      }}>
        <label>Unità produttiva / codice<input name="query" className={control}/></label>
        {cycles.length > 0 && <label>Filtra per coltura<select name="crop" className={control}><option value="">Tutte le colture</option>{[...new Set(cycles.map(c=>c.fields.crop))].sort().map(crop=><option key={crop}>{crop}</option>)}</select></label>}
        <label>Varietà<input name="variety" className={control}/></label>
        <label>Anno<select name="year" className={control} defaultValue={location.year}><option value="">Qualsiasi</option>{[...new Set([location.year,...cycles.map(c=>c.year)])].sort().map(year=><option key={year}>{year}</option>)}</select></label>
        <label><input type="checkbox" name="harvest"/> Solo con data di raccolta</label>
        <label>Da confermare<select name="confirmed" className={control}><option value="">Qualsiasi</option><option value="yes">Sì</option><option value="no">No</option></select></label>
        <label>Attive dal<input type="date" name="from" className={control}/></label>
        <label>Attive al<input type="date" name="until" className={control}/></label>
        <button className={secondary}>Filtra tabella</button>
      </form>
      <div className="overflow-x-auto"><table className="w-full text-left">
        <thead><tr>{[...(mode==='bulk'?['Seleziona']:[]),'Nome o codice','Coltura / varietà','Tipo','Comune','Pratica agronomica','Superficie (ha)','Periodo','Impianto','Fioritura / prima raccolta prevista','Prima data utile di raccolta','Operazioni'].map(label=><th className="border-b p-2" key={label}>{label}</th>)}</tr></thead>
        <tbody>{visible.map(cycle=>{
          const harvest=earliestCycleHarvest(entries,cycle.parcel,cycle.fields.start,cycle.fields.end,cycle.fields.harvest)
          const operations=entries.filter(entry=>!entry.details.voided_at&&matchesNotebookParcel(entry,cycle.parcel)
            &&entry.date>=cycle.fields.start&&entry.date<=cycle.fields.end)
          return <tr key={cycle.id} className="border-b">
          {mode==='bulk'&&<td><input type="checkbox" aria-label={'Seleziona '+cycle.fields.name} checked={selected.includes(cycle.id)} onChange={event=>setSelected(event.target.checked?[...selected,cycle.id]:selected.filter(id=>id!==cycle.id))}/></td>}
          <td className="p-2">{writable?<button className="underline" type="button" onClick={()=>open('edit',cycle)}>{cycle.fields.name}</button>:cycle.fields.name} {cycle.fields.code}</td>
          <td>{[cycle.fields.crop,cycle.fields.variety].filter(Boolean).join(' / ')}</td><td>{cycle.fields.type}</td>
          <td>{parcels.find(row=>row.id===cycle.parcel)?.cadastral_municipality??'—'}</td><td>{cycle.fields.protocol||'—'}</td><td>{cycle.area}</td>
          <td>{cycle.fields.start} – {cycle.fields.end}</td><td>{cycle.fields.planting||'—'}</td>
          <td>{[cycle.fields.flowerStart,cycle.fields.flowerEnd,cycle.fields.harvest].filter(Boolean).join(' / ')||'—'}</td>
          <td>{harvest.earliest||'—'}{harvest.incomplete&&<small className="block">Verifica i tempi di carenza mancanti</small>}</td>
          <td>{operations.length>0 ? <details><summary>{operations.length} registrazioni</summary><ul>
            {operations.map(entry=><li key={entryKey(entry)}><Link className="underline" href={notebookHref({
              ...location,tab:'Operazioni',year:Number(entry.date.slice(0,4)),parcel:cycle.parcel,detail:entryKey(entry)
            })}>{entry.date} · {entry.kind} · {entry.title}</Link></li>)}
          </ul></details> : '—'}</td>
        </tr>})}</tbody>
      </table></div>
      {!visible.length && registry?.key===key && !loadError && <p>{cycles.length ? 'Nessuna unità produttiva corrisponde ai filtri.' : 'Nessuna unità produttiva registrata.'}</p>}
      {writable&&mode==='bulk'&&<form onSubmit={event=>{
        event.preventDefault()
        const confirmed=String(new FormData(event.currentTarget).get('confirmed'))
        const ids=new Set(visible.filter(cycle=>selected.includes(cycle.id)).map(cycle=>cycle.id))
        if(ids.size)void persist(current=>current.map(cycle=>ids.has(cycle.id)?{...cycle,fields:{...cycle.fields,confirmed}}:cycle))
      }}>
        <label>Da confermare<select name="confirmed" className={control}><option value="yes">Sì</option><option value="no">No</option></select></label>
        <button className={primary} disabled={busy||!visible.some(cycle=>selected.includes(cycle.id))}>Salva modifiche alle unità selezionate</button>
      </form>}
    </>}
    <details>
      <summary>Appezzamenti del Piano di coltivazione</summary>
      <ul>{parcels.filter(plot=>!location.parcel||plot.id===location.parcel).map(plot=>
        <li key={String(plot.id)} className="flex flex-wrap gap-3 py-1">
          <Link className="underline" href={notebookHref({...location,tab:'Anagrafiche e documenti',detail:'farm_parcels:'+plot.id})}>{plot.name}</Link>
          <Link className="underline" href={notebookHref({...location,detail:'successioni',parcel:String(plot.id)})}>Successioni colturali</Link>
        </li>)}</ul>
    </details>
    {location.parcel&&<Link className="underline" href={notebookHref({...location,detail:'successioni'})}>Successioni dell’appezzamento</Link>}
  </section>
}
