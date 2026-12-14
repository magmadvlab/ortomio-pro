'use client'

import Link from 'next/link'
import {LotOrigin} from './LotOrigin'
import {lotTarget} from '@/services/notebookOrigin'
import { DispatchPrint } from './DispatchPrint'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import {campaignYear,campaignPeriod,inCampaign,type CampaignStart} from '@/services/notebookCampaign'
import { readNotebookSettings } from '@/services/notebookSettings'
import { readFarmNotes,type FarmNote } from '@/services/notebookFarmNotes'
import { planPages } from '@/services/cultivationPlan'
import { notebookHref, type NotebookLocation } from '@/services/workspaceNavigation'
import { ProductionReceipts } from './ProductionReceipts'
import { planClient } from './PlanList'
import { control, primary, secondary } from './FarmProfileForm'

type Harvest = {
  parcel_ids: string[] | null
  id: string; harvest_date: string; plant_name: string; variety: string | null; quantity: number
  unit: string; field_row_id: string | null; zone_id: string | null
}
type Plot = { id: string; name: string; field_row_id?: string | null; zone_id?: string | null }
type Line = {
  dispatch_id: string; source_key: string; operation_id: string | null; harvest_id: string | null; product: string; variety: string | null; harvest_on: string
  unit: string; quantity: number; packages: number | null; intended_use: string; parcel_ids: string[]; parcel_names: string[]
}
type Dispatch = {
  id: string; dispatched_on: string; ddt_number: number; ddt_year: number; other_document: string
  destination: string; qualification: string; notes: string; share_notes: boolean
}

export function ProductionDispatches({ location, today, readOnly, plots, campaignStart }: {
  location: NotebookLocation; campaignStart:CampaignStart; today: string; readOnly: boolean; plots: Plot[]
}) {
  const { garden, year } = location
  const [target,setTarget]=useState<ReturnType<typeof lotTarget>>(null)
  const [view, setView] = useState<'farm' | 'in' | 'out' | 'new'>('farm')
  useEffect(()=>{
    const sync=()=>{
      const next=lotTarget(window.location.hash)
      setTarget(next)
      if(next)setView('out')
    }
    sync()
    window.addEventListener('hashchange',sync)
    return ()=>window.removeEventListener('hashchange',sync)
  },[])
  const [data, setData] = useState<{harvests: Harvest[]; dispatches: Dispatch[]; lines: Line[]; sites: string[]}>()
  const [revision, refresh] = useState(0)
  const [farms,setFarms]=useState<FarmNote[]>([])
  const [automaticNumber,setAutomaticNumber]=useState(true)
  const [note,setNote]=useState('')
  const [shareNote,setShareNote]=useState(false)
  const [error, setError] = useState('')
  const [date, setDate] = useState(today)
  const [selected, setSelected] = useState<string[]>([])
  const [filters, setFilters] = useState({ddt:'', product:'', plot:location.parcel, year:String(year)})
  const [saved, setSaved] = useState('')
  const [busy, setBusy] = useState(false)
  const request = useRef<{id:string; key:string}>()
  const pending = useRef(false)

  useEffect(() => {
    let active = true
    async function load() {
      const db = planClient()
      const [harvests, dispatches, lines, siteRows] = await Promise.all([
        planPages(offset => db.from('notebook_dispatch_sources').select('id,harvest_date,plant_name,variety,quantity,unit,field_row_id,zone_id,parcel_ids')
          .eq('garden_id',garden).order('harvest_date',{ascending:false}).order('id').range(offset,offset+99)),
        planPages(offset => db.from('notebook_production_dispatches').select('id,dispatched_on,ddt_number,ddt_year,other_document,destination,qualification,notes,share_notes')
          .eq('garden_id',garden).order('dispatched_on',{ascending:false}).order('ddt_number',{ascending:false}).order('id').range(offset,offset+99)),
        planPages(offset => db.from('notebook_production_dispatch_lines').select('*')
          .eq('garden_id',garden).order('dispatch_id').order('harvest_id').range(offset,offset+99)),
        planPages(offset => db.from('notebook_delivery_sites').select('name').eq('garden_id',garden).order('name').range(offset,offset+99)),
      ])
      if (active) setData({harvests,dispatches,lines,sites:siteRows.map(row=>String(row.name))})
    }
    void load().catch(() => { if (active) setError('Impossibile leggere le partite di produzione.') })
    return () => { active = false }
  }, [garden,revision])

  const harvests = data?.harvests ?? []
  const dispatches = data?.dispatches ?? []
  const lines = data?.lines ?? []
  const used = new Map<string,number>()
  const byDispatch = new Map<string,Line[]>()
  for (const line of lines) {
    used.set(line.source_key,(used.get(line.source_key)??0)+Number(line.quantity))
    const group = byDispatch.get(line.dispatch_id) ?? []
    group.push(line)
    byDispatch.set(line.dispatch_id,group)
  }
  const remaining = (row: Harvest) => Math.round((Number(row.quantity)-(used.get(row.id)??0))*1e9)/1e9
  const sources = (row: Harvest) => plots.filter(plot =>
    row.parcel_ids ? row.parcel_ids.includes(plot.id) : row.field_row_id ? plot.field_row_id===row.field_row_id : !!row.zone_id && plot.zone_id===row.zone_id)
  const available = harvests.filter(row => row.harvest_date<=date && remaining(row)>0)
  const products = [...new Set([...harvests.map(row=>row.plant_name),...lines.map(row=>row.product)])].sort()
  const years = [...new Set([String(year),...(view==='out'?dispatches.map(row=>String(row.ddt_year)):harvests.map(row=>String(campaignYear(row.harvest_date,campaignStart))))])].sort()
  const predicted = Math.max(0,...dispatches.filter(row=>String(row.ddt_year)===date.slice(0,4)).map(row=>row.ddt_number))+1
  const harvestPeriod=filters.year ? campaignPeriod(Number(filters.year),campaignStart) : null
  const farmRows = harvests.filter(row=>(!harvestPeriod||inCampaign(row.harvest_date,harvestPeriod))
    && (!filters.product||row.plant_name===filters.product) && (!filters.plot||sources(row).some(plot=>plot.id===filters.plot)))
  const outRows = dispatches.filter(row=>target ? row.id===target.dispatch && byDispatch.get(row.id)?.some(l=>l.source_key===target.key) : (!filters.year||String(row.ddt_year)===filters.year)
    && (!filters.ddt||(`${row.ddt_number}/${row.ddt_year}`).includes(filters.ddt))
    && (byDispatch.get(row.id)??[]).some(line=>(!filters.product||line.product===filters.product)
      && (!filters.plot||line.parcel_ids.includes(filters.plot))))

  async function newDispatch() {
    if (busy || readOnly || view==='new') return
    setBusy(true);setError('');setSaved('')
    try {
      const db=planClient()
      const [current,settings]=await Promise.all([readFarmNotes(db,garden),readNotebookSettings(db,garden)])
      setAutomaticNumber(settings.automatic_ddt_number)
      setFarms(current)
      setNote(current.length===1 ? current[0].ddt_default_note : '')
      setShareNote(settings.show_ddt_note)
      setView('new')
    } catch {setError('Lettura delle impostazioni della partita non riuscita. Riprova ad aprire una nuova partita.')}
    finally {setBusy(false)}
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current || readOnly) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const form = new FormData(event.currentTarget)
      const input = {
        ...(!automaticNumber && {ddtNumber:Number(form.get('ddtNumber'))}),
        date, otherDocument:String(form.get('otherDocument')??'').trim(), destination:String(form.get('destination')??'').trim(),
        qualification:String(form.get('qualification')??'').trim(), notes:String(form.get('notes')??'').trim(),
        shareNotes:form.has('shareNotes'),
        lines:available.filter(row=>selected.includes(row.id)).map(row=>({
          harvestId:row.id, quantity:Number(form.get('quantity-'+row.id)),
          packages:form.get('packages-'+row.id) || null, intendedUse:String(form.get('use-'+row.id)??'').trim(),
        })),
      }
      const key = JSON.stringify(input)
      if (request.current?.key!==key) request.current={key,id:crypto.randomUUID()}
      const result = await planClient().rpc('save_notebook_production_dispatch',{
        p_garden:garden,p_id:request.current.id,p_input:input,
      })
      if (result.error) throw Error(result.error.message)
      setSaved(`Partita registrata · DDT ${result.data}/${date.slice(0,4)}`)
      setSelected([])
      request.current=undefined
      setFilters({ddt:'',product:'',plot:'',year:date.slice(0,4)})
      setView('out')
      refresh(value=>value+1)
    } catch (cause) {
      setError(cause instanceof Error?cause.message:'Salvataggio non riuscito.')
    } finally { pending.current=false;setBusy(false) }
  }

  return <section className="space-y-4">
    <h2 className="text-xl font-semibold">Partite di produzione</h2>
    <nav aria-label="Viste delle partite di produzione" className="flex flex-wrap gap-2">
      <button type="button" className={view==='farm'?primary:secondary} disabled={busy} onClick={()=>setView('farm')}>Produzioni aziendali</button>
      <button type="button" className={view==='in'?primary:secondary} disabled={busy} onClick={()=>setView('in')}>Produzioni in ingresso</button>
      <button type="button" className={view==='out'?primary:secondary} disabled={busy} onClick={()=>setView('out')}>Produzioni in uscita</button>
      {!readOnly && <button type="button" className={view==='new'?primary:secondary} disabled={busy||!data} onClick={newDispatch}>Nuova partita di produzione</button>}
    </nav>
    {view==='in' ? <ProductionReceipts garden={garden} year={year} today={today} readOnly={readOnly}/> : <>
    {saved && <p role="status">{saved}</p>}
    {error && <p role="alert">{error} <button type="button" className="underline" onClick={()=>{setError('');refresh(value=>value+1)}}>Riprova la lettura</button></p>}
    {!data && !error && <p role="status">Caricamento delle partite…</p>}
    {data && view==='new' && <form className="space-y-4" onSubmit={save}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Data<input type="date" className={control} required max={today} value={date}
          onChange={event=>{setDate(event.target.value);setSelected([])}}/></label>
        {automaticNumber ? <div><p>Numero DDT proposto · {date ? `${predicted}/${date.slice(0,4)}` : 'Seleziona la data'}</p>
          <button type="button" className={secondary} onClick={()=>refresh(value=>value+1)}>Ricalcola numero DDT</button>
          <p className="text-sm">Il numero definitivo viene assegnato al salvataggio.</p></div> :
          <label>Numero DDT<input name="ddtNumber" type="number" className={control} min="1" max="2147483647" step="1" required/>
            <span className="text-sm">Anno del documento · {date.slice(0,4)}</span></label>}
        <label>Altro documento fiscale<input className={control} name="otherDocument" maxLength={200}/></label>
        <label>Produzione conferita a<input className={control} name="destination" list="dispatch-sites" required maxLength={200} defaultValue="Vendita diretta / altro"/>
          <datalist id="dispatch-sites">{data.sites.map(name=><option key={name} value={name}/>)}</datalist></label>
        <label>Qualifica<input className={control} name="qualification" required maxLength={200} defaultValue="AA - Altro"/></label>
        {farms.length>1&&<label>Carica nota aziendale<select defaultValue="" className={control}
          onChange={event=>{const farm=farms.find(row=>row.id===event.target.value);if(farm)setNote(farm.ddt_default_note)}}>
          <option value="">Scegli azienda</option>{farms.map(farm=><option key={farm.id} value={farm.id}>{farm.legal_name}</option>)}</select></label>}
        <label>Descrizione / note<textarea className={control} name="notes" maxLength={4000}
          value={note} onChange={event=>setNote(event.target.value)}/></label>
      </div>
      <label className="block"><input type="checkbox" name="shareNotes" checked={shareNote} onChange={event=>setShareNote(event.target.checked)}/> Indica la nota come condivisibile</label>
      <p>Anteprima nota destinatario · {shareNote && note.trim() ? note.trim() : 'Nessuna nota condivisa'}</p>
      <fieldset className="space-y-3">
        <legend className="font-semibold">Raccolte / Produzioni aziendali</legend>
        {!available.length && <p>Nessuna raccolta disponibile alla data indicata. <Link className="underline" href={notebookHref({...location,tab:'Raccolte',detail:''})}>Apri Raccolte</Link></p>}
        {available.map(row=><div key={row.id} className="rounded border p-3">
          <label><input type="checkbox" checked={selected.includes(row.id)} onChange={event=>setSelected(
            current=>event.target.checked?[...current,row.id]:current.filter(id=>id!==row.id))}/>
            {' '}{row.plant_name} · {row.harvest_date} · {remaining(row)} {row.unit} disponibili</label>
          {selected.includes(row.id) && <div className="grid gap-2 sm:grid-cols-3">
            <label>Quantità<input className={control} name={'quantity-'+row.id} type="number" step="any" min="0.000000001" max={remaining(row)} required/></label>
            <label>Colli<input className={control} name={'packages-'+row.id} type="number" step="1" min="1"/></label>
            <label>Impiego<input className={control} name={'use-'+row.id} maxLength={200}/></label>
          </div>}
        </div>)}
      </fieldset>
      <button className={primary} disabled={busy||!selected.length}>Salva partita</button>
    </form>}
    {data && view!=='new' && <>
      <form data-notebook-filters className="flex flex-wrap items-end gap-3" key={JSON.stringify(filters)} onSubmit={event=>{
        event.preventDefault()
        const form=new FormData(event.currentTarget)
        setFilters({ddt:String(form.get('ddt')??'').trim(),product:String(form.get('product')),plot:String(form.get('plot')),year:String(form.get('year'))})
      }}>
        {view==='out' && <label>DDT<input className={control} name="ddt" defaultValue={filters.ddt}/></label>}
        <label>Produzione agricola<select className={control} name="product" defaultValue={filters.product}><option value="">Qualsiasi</option>{products.map(product=><option key={product}>{product}</option>)}</select></label>
        <label>Unità produttiva<select className={control} name="plot" defaultValue={filters.plot}><option value="">Qualsiasi</option>{plots.map(plot=><option value={plot.id} key={plot.id}>{plot.name}</option>)}</select></label>
        <label>{view==='out'?'Anno DDT':'Campagna'}<select className={control} name="year" defaultValue={filters.year}><option value="">Qualsiasi</option>{years.map(value=><option key={value}>{value}</option>)}</select></label>
        <button className={secondary}>Filtra tabella</button>
      </form>
      {view==='farm' ? <ul className="divide-y">
        {farmRows.map(row=><li key={row.id} className="py-2">
          <strong>{row.plant_name}</strong> · {row.harvest_date} · Caricata {row.quantity} {row.unit} · Residua {remaining(row)} {row.unit}
          <p>{[row.variety,...sources(row).map(plot=>plot.name)].filter(Boolean).join(' · ')}</p>
        </li>)}
      </ul> : <ul className="divide-y">
        {target&&<li><button className={secondary} onClick={()=>{window.history.replaceState(null,'',window.location.pathname+window.location.search);setTarget(null)}}>Mostra tutte le uscite</button>{!outRows.length&&' Lotto non disponibile.'}</li>}
        {outRows.map(row=><li key={row.id} className="py-2">
          <details open={target?.dispatch===row.id||undefined}>
            <summary>{row.dispatched_on} · DDT {row.ddt_number}/{row.ddt_year} · {row.destination}</summary>
            <DispatchPrint document={row} lines={byDispatch.get(row.id)??[]}/>
            <p className="print:hidden">{[row.qualification,row.other_document,row.notes].filter(Boolean).join(' · ')}</p>
            <ul>{(byDispatch.get(row.id)??[]).filter(line=>!target||line.source_key===target.key).map(line=><li key={line.source_key}>
              {line.product} · {line.quantity} {line.unit}{line.packages ? ` · ${line.packages} colli` : ''}
              <p>{[line.intended_use,line.variety,...line.parcel_names].filter(Boolean).join(' · ')}</p>
              <Link className="underline" href={notebookHref({...location,tab:'Raccolte',year:campaignYear(line.harvest_on,campaignStart),parcel:'',detail:line.operation_id?'operation:'+line.operation_id:('harvest_logs:'+line.harvest_id+':Raccolta')})}>
                Raccolta di origine · {line.harvest_on}
              </Link>
              <LotOrigin product={line.product} garden={garden} year={row.ddt_year} dispatch={row.id} source={line.source_key} date={row.dispatched_on} readOnly={readOnly}/>
            </li>)}</ul>
          </details>
        </li>)}
      </ul>}
      {!(view==='farm'?farmRows:outRows).length && <p>Nessuna partita trovata per i criteri impostati.</p>}
    </>}
    </>}
  </section>
}
