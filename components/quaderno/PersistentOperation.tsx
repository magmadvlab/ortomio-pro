'use client'

import {WholeAreaField} from './WholeAreaField'
import {selectedAreaSqm} from '@/services/notebookSelectedArea'
import {partialAreaText} from '@/services/notebookPartialAreas'
import {NotebookBbchField} from './NotebookBbchField'
import {readBbch,bbchCode} from '@/services/notebookBbch'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {inCampaign,type CampaignPeriod} from '@/services/notebookCampaign'
import { directoryRows, type DirectoryRow } from '@/services/notebookDirectory'
import { notebookOperationForms, tankCalculation } from '@/services/notebookOperationForms'
import { planPages } from '@/services/cultivationPlan'
import { control, primary, secondary } from './FarmProfileForm'
import { planClient, PlanList } from './PlanList'

type Choice = { id: string; name: string; hectares?:number }
type Cycle = {id:string; parcel_id:string; fields:{start:string;end:string;name?:string;crop:string;variety?:string}}
type RecordRow = {
  recorded_context?:{id:string;name:string;crop:string|null;variety?:string|null;cycleId:string|null}[]|null
  id: string; occurred_on: string; details: Record<string, string | number | boolean>
  parcel_ids: string[]; operator_ids: string[]; equipment_ids: string[]; notes: string
}

function Choices({ name, label, rows }: { name: string; label: string; rows: Choice[] }) {
  return <fieldset className="space-y-1">
    <legend className="font-medium">{label}</legend>
    {rows.length ? rows.map(row => <label key={row.id} className="block">
      <input type="checkbox" name={name} value={row.id}/> {row.name}
    </label>) : <p className="text-sm">Nessuna voce disponibile.</p>}
  </fieldset>
}

export function PersistentOperation({ manualArea, bbchEnabled, operation, garden, period, parcel, plots, today, readOnly, selectedId, onSaved }: {
  manualArea:boolean; bbchEnabled:boolean; operation: string; garden: string; period: CampaignPeriod; parcel: string; plots: Choice[]; today: string; readOnly: boolean; selectedId?: string; onSaved:()=>void
}) {
  const definition = notebookOperationForms[operation]
  const calculator = operation === 'Calcola botte'
  const [creating, setCreating] = useState(false)
  const [selectedIds,setSelectedIds]=useState<string[]>([])
  const [day,setDay]=useState('')
  const [cycles,setCycles]=useState<Cycle[]|null>()
  useEffect(()=>{
    if(!creating || !definition.units) return
    let current=true
    setCycles(undefined)
    void planPages<Cycle>(offset=>planClient().from('notebook_production_cycles')
      .select('id,parcel_id,fields').eq('garden_id',garden).order('id').range(offset,offset+99))
      .then(rows=>{if(current)setCycles(rows)},()=>{if(current)setCycles(null)})
    return ()=>{current=false}
  },[garden,creating,definition.units])
  const wholeArea=selectedAreaSqm(plots.filter(p=>selectedIds.includes(p.id)))
  const [localized, setLocalized] = useState(false)
  const [revision, refresh] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [resources, setResources] = useState<{operators: DirectoryRow[]; equipment: DirectoryRow[]}>()
  const pending = useRef(false)
  const requestId = useRef('')
  useEffect(() => {
    if (calculator) return
    let active = true
    const db = planClient()
    void Promise.all([directoryRows(db, garden, 'farm_operators'),
      directoryRows(db, garden, 'farm_equipment')]).then(([operators, equipment]) => {
      if (active) setResources({operators, equipment})
    }, () => { if (active) setError('Impossibile leggere operatori e attrezzature.') })
    return () => { active = false }
  }, [garden, calculator])
  const load = useCallback(async () => {
    const db = planClient()
    return await planPages(offset => {
      let query = db.from('notebook_operation_records').select('*').eq('garden_id', garden).eq('operation', operation)
        .gte('occurred_on', period.from).lte('occurred_on', period.to)
      if (parcel && definition.units) query = query.contains('parcel_ids', [parcel])
      return query.order('occurred_on', {ascending:false}).order('id').range(offset, offset+99)
    }) as RecordRow[]
  }, [definition.units, garden, operation, parcel, period])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current || readOnly) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const form = new FormData(event.currentTarget)
      const date = String(form.get('date'))
      const parcels = form.getAll('parcel').map(String)
      if (definition.units && parcels.length && !cycles) throw Error('Verifica i cicli colturali prima di confermare.')
      if (!inCampaign(date,period) || date>today) throw Error('Seleziona una data valida nella campagna.')
      if (definition.units && !parcels.length) throw Error('Seleziona almeno un’unità produttiva.')
      const details: Record<string, string | number | boolean> = {}
      for (const [key,label,type,optional] of definition.fields) {
        if (type === 'boolean') { details[key] = form.has(key); continue }
        const value = String(form.get(key) ?? '').trim()
        if (!value && optional) continue
        if (!value) throw Error('Compila '+label+'.')
        const amount = Number(value)
        if (type === 'number' && (!Number.isFinite(amount) || amount < 0)) throw Error('Verifica '+label+'.')
        details[key] = type === 'number' ? amount : value
      }
      if (definition.units && bbchEnabled) Object.assign(details,readBbch(form))
      if (manualArea && definition.units && form.get('effectiveAreaSqm')) {
        const area=Number(form.get('effectiveAreaSqm'))
        if (!Number.isFinite(area)||area<=0) throw Error('Indica una superficie effettiva positiva.')
        details.effectiveAreaSqm=area
      }
      if(!manualArea && form.has('wholeSelectedArea') && wholeArea)details.effectiveAreaSqm=wholeArea
      if(manualArea && definition.units){
        const portion=String(form.get('fraction')??'').trim()
        if(portion) details.fraction=portion
        if(form.get('bufferAreaSqm')){
          const buffer=Number(form.get('bufferAreaSqm'))
          if(!Number.isFinite(buffer)||buffer<=0)throw Error('Indica una superficie positiva per la fascia esclusa.')
          details.bufferAreaSqm=buffer
        }
      }
      if (operation==='Raccolte' && Number(details.quantity)<=0) throw Error('Indica una quantità raccolta positiva.')
      if (operation === 'Irrigazioni' && localized &&
        (typeof details.until !== 'string' || details.until < date || !details.frequency))
        throw Error('Indica data di fine e frequenza dell’irrigazione localizzata.')
      if (calculator) Object.assign(details, tankCalculation(Number(details.area), Number(details.width),
        Number(details.capacity), Number(details.nozzles), Number(details.flow), Number(details.speed)))
      requestId.current ||= crypto.randomUUID()
      const {error} = await planClient().from('notebook_operation_records').insert({
        id: requestId.current, garden_id: garden, operation, occurred_on: date, parcel_ids: parcels,
        operator_ids: form.getAll('operator').map(String), equipment_ids: form.getAll('equipment').map(String),
        details:{...details,...(parcels.length?{cycleChoices:Object.fromEntries(parcels.flatMap(id=>{
          const cycle=form.get('cycle-'+id)
          return cycle?[[id,String(cycle)]]:[]
        }))}:{})}, notes: String(form.get('notes') ?? '').trim(),
      })
      if (error) throw Error(error.message)
      requestId.current = ''
      setCreating(false)
      setLocalized(false)
      refresh(value => value + 1)
      onSaved()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Salvataggio non riuscito.')
    } finally { pending.current = false; setBusy(false) }
  }

  return <div className="space-y-4 py-3">
    <div className="flex flex-wrap gap-2">
      <button type="button" className={secondary} disabled={busy} onClick={() => setCreating(false)}>Elenco</button>
      {!readOnly && <button type="button" className={primary} onClick={() => {setSelectedIds([]);setDay('');setCreating(true)}}>
        {calculator ? 'Nuovo calcolo' : 'Nuova operazione'}
      </button>}
    </div>
    {error && <p role="alert">{error}</p>}
    {creating ? <form onChange={event=>{
      if ((event.target as HTMLInputElement).name==='parcel')setSelectedIds(new FormData(event.currentTarget).getAll('parcel').map(String))
    }} onSubmit={save} className="space-y-4">
      <label className="block">Data<input name="date" type="date" required onChange={event=>setDay(event.target.value)} min={period.from}
        max={period.to<today ? period.to : today} className={control}/></label>
      {definition.units && <Choices name="parcel" label="Unità produttive" rows={plots}/>}
      {definition.units && day && selectedIds.map(id=>{
        const field=plots.find(p=>p.id===id)?.name??id
        if(!cycles) return <p key={id} role="status">{field} · {cycles===null?'Cicli non disponibili. Verifica prima di confermare.':'Lettura dei cicli…'}</p>
        const choices=cycles.filter(c=>c.parcel_id===id && c.fields.start<=day && c.fields.end>=day)
        if(!choices.length) return <p key={id}>{field} · Ciclo da verificare</p>
        return <label key={id+day} className="block">Ciclo colturale · {field}
          <select className={control} name={'cycle-'+id} required defaultValue={choices.length===1?choices[0].id:''}>
            {choices.length>1&&<option value="">Scegli il ciclo del lavoro</option>}
            {choices.map(c=><option key={c.id} value={c.id}>{c.fields.name} · {c.fields.crop} {c.fields.variety} · {c.fields.start} – {c.fields.end} · {c.id.slice(0,8)}</option>)}
          </select>
        </label>
      })}
      {definition.units && bbchEnabled && <NotebookBbchField/>}
      {definition.units && manualArea && <details><summary>Dettaglio delle superfici parziali</summary>
        <label>Porzione interessata<input name="fraction" className={control} maxLength={500}/></label>
        <label>Buffer zone esclusa (m²)<input name="bufferAreaSqm" className={control} type="number" step="any" min="0"/></label>
        <p>Indica la superficie effettiva già al netto della fascia esclusa.</p>
      </details>}
      {definition.units && !manualArea && <WholeAreaField key={selectedIds.join()} area={wholeArea}/>}
      {definition.units && manualArea && <label>Superficie effettiva complessiva (m²)<input name="effectiveAreaSqm" className={control} type="number" step="any" min="0"/></label>}
      <div className="grid gap-3 sm:grid-cols-2">
        {definition.fields.map(([key,label,type,optional]) => {
          const conditional = operation === 'Irrigazioni' && (key === 'until' || key === 'frequency')
          if (conditional && !localized) return null
          return <label key={key} className="block">{label}
            {type === 'boolean' ? <input className="ml-2" name={key} type="checkbox"
              onChange={event => { if (operation === 'Irrigazioni') setLocalized(event.target.checked) }}/> :
              <input className={control} name={key} type={type ?? 'text'} required={!optional || conditional}
                step={type === 'number' ? (['workers','nozzles'].includes(key) ? '1' : 'any') : undefined}
                min={type === 'number' ? 0 : undefined} maxLength={500}/>}
          </label>
        })}
      </div>
      {!calculator && resources && <Choices name="operator" label="Operatori" rows={resources.operators}/>}
      {definition.equipment && resources && <Choices name="equipment" label="Attrezzature" rows={resources.equipment}/>}
      {!calculator && <label className="block">Nota<textarea name="notes" className={control} maxLength={4000}/></label>}
      <button className={primary} disabled={busy || (!calculator && !resources)}>{calculator ? 'Calcola e salva' : 'Salva'}</button>
    </form> : <PlanList key={revision} title={calculator ? 'Calcoli salvati' : 'Registrazioni'} load={load}
      empty={calculator ? 'Nessun calcolo salvato.' : 'Nessuna registrazione per la campagna selezionata.'}>{rows =>
        <ul className="divide-y">{rows.map(row => <li key={row.id} className="py-2">
          <details open={row.id===selectedId || undefined}>
            <summary>{row.occurred_on.split('-').reverse().join('/')} · {String(row.details.product ?? row.details.method ?? operation)}</summary>
            {['Concia sementi','Disinfestazione magazzini derrate','Trattamenti su Derrata'].includes(operation) &&
              <p className="my-2 break-words">Se è stato usato un fitosanitario, verifica la riga nel registro e collega questa attività nei dati integrativi. ID operazione <code>{row.id}</code></p>}
            {operation==='Raccolte' && !readOnly && !(row.details.product && Number(row.details.quantity)>0 && row.details.unit) &&
              <form className="space-y-2" onSubmit={async event=>{
                event.preventDefault()
                if(pending.current)return
                const values=new FormData(event.currentTarget)
                pending.current=true;setBusy(true);setError('')
                try {
                  const {error}=await planClient().rpc('complete_notebook_harvest',{p_garden:garden,p_id:row.id,
                    p_product:String(values.get('product')).trim(),p_quantity:Number(values.get('quantity')),p_unit:String(values.get('unit')).trim()})
                  if(error)throw error
                  refresh(value=>value+1)
                  onSaved()
                } catch {setError('Completamento del lotto non riuscito. Rileggi la raccolta prima di riprovare.')}
                finally {pending.current=false;setBusy(false)}
              }}>
                <p>Completa il lotto per rendere disponibile la raccolta nelle produzioni in uscita.</p>
                <label>Prodotto raccolto<input className={control} name="product" required maxLength={200} readOnly={typeof row.details.product==='string' && !!row.details.product.trim()} defaultValue={String(row.details.product??'')}/></label>
                <label>Quantità raccolta<input className={control} name="quantity" required type="number" step="any" min="0" readOnly={typeof row.details.quantity==='number' && row.details.quantity>0} defaultValue={String(row.details.quantity??'')}/></label>
                <label>Unità di misura<input className={control} name="unit" required maxLength={25} readOnly={typeof row.details.unit==='string' && !!row.details.unit.trim()} defaultValue={String(row.details.unit??'')}/></label>
                <button className={primary} disabled={busy}>Completa lotto</button>
              </form>}
            <dl className="space-y-1 py-2">
              {definition.fields.map(([key,label]) => row.details[key] === undefined ? null :
                <div key={key}><dt className="inline font-medium">{label}</dt> <dd className="inline">{typeof row.details[key] === 'boolean' ? row.details[key] ? 'Sì' : 'No' : row.details[key]}</dd></div>)}
              {bbchCode(row.details.bbchStage) && <div>BBCH {bbchCode(row.details.bbchStage)}</div>}
              {row.details.effectiveAreaSqm!=null&&<div>Superficie effettiva · {row.details.effectiveAreaSqm} m²</div>}
              {partialAreaText(row.details) && <div>{partialAreaText(row.details)}</div>}
              {calculator && <><div>Acqua totale · {Number(row.details.waterLitres).toLocaleString('it-IT')} L</div>
                <div>Botti · {row.details.tanks}</div><div>Durata · {Number(row.details.minutes).toLocaleString('it-IT')} min</div></>}
              {row.recorded_context?.map(u=><div key={u.id}>{u.name} · {u.crop || 'Ciclo da verificare'} {u.variety}</div>)}
              {([[row.parcel_ids, row.recorded_context??plots, 'Unità produttive'], [row.operator_ids, resources?.operators, 'Operatori'],
                [row.equipment_ids, resources?.equipment, 'Attrezzature']] as const).map(([ids, choices, label]) =>
                  ids.length ? <div key={label}>{label} · {ids.map(id => choices?.find(choice => choice.id===id)?.name ?? id).join(', ')}</div> : null)}
              {row.notes && <div>Nota · {row.notes}</div>}
            </dl>
          </details>
        </li>)}</ul>}
    </PlanList>}
  </div>
}
