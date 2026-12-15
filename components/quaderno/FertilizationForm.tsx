'use client'

import {WholeAreaField} from './WholeAreaField'
import {selectedAreaSqm} from '@/services/notebookSelectedArea'
import {NotebookBbchField} from './NotebookBbchField'
import {readBbch} from '@/services/notebookBbch'
import Link from 'next/link'
import { useAuth } from '@/packages/core/hooks/useAuth'
import { verifyCycleCoverage } from '@/services/productionCycleStorage'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { PhytoProductionUnits } from '@/components/nutrition/PhytoProductionUnits'
import { getSupabaseClient } from '@/config/supabase'
import type { PhytoUnitOption } from '@/services/cultivationPlan'
import { directoryRows, type DirectoryRow } from '@/services/notebookDirectory'
import { fertilizerApplicationMethods, type NotebookFertilizationInput } from '@/services/notebookFertilizationService'
import { fertilizerUnits } from '@/services/notebookFertilizers'
import { notebookHref } from '@/services/workspaceNavigation'
import { control, primary, registryError, secondary } from './FarmProfileForm'
import { useFertilizerStock } from './useFertilizerStock'

export const fertilizerMethods: Record<typeof fertilizerApplicationMethods[number], string> = {
  broadcast: 'A spaglio', band: 'Localizzata in banda', manual: 'Manuale',
  surface: 'Copertura', incorporated: 'Incorporato', fertigation: 'Fertirrigazione', foliar: 'Fogliare',
}

type Named = {id: string; name: string}
type ProductLine = {inventoryId: string; movementId: string; quantity: string; manualName?:string; unit?:typeof fertilizerUnits[number]; liquidSlurry?:boolean; dryBasis?:boolean}

function ResourceChoices({ title, rows, selected, onChange }: {
  title: string; rows: DirectoryRow[]; selected: string[]; onChange: (ids: string[]) => void
}) {
  return <fieldset className="space-y-2"><legend className="font-semibold">{title}</legend>
    {!rows.length && <p className="text-sm text-gray-600">Nessuna voce in anagrafica.</p>}
    {rows.map(row => <label key={row.id} className="flex items-center gap-2">
      <input type="checkbox" checked={selected.includes(row.id)} onChange={event => onChange(
        event.target.checked ? [...selected, row.id] : selected.filter(id => id !== row.id)
      )} />
      {row.name}{row.plate_or_serial && ` · ${row.plate_or_serial}`}
    </label>)}
  </fieldset>
}

function WaterAmount({ label, name }: {label: string; name: string}) {
  return <fieldset><legend className="font-semibold">{label}</legend>
    <div className="grid gap-2 sm:grid-cols-2">
      <label>Valore<input className={control} name={name} type="number" min="0" step="any" /></label>
      <label>Unità di misura<input className={control} name={name + 'Unit'} maxLength={32} /></label>
    </div>
  </fieldset>
}

function readWater(form: FormData, name: string, label: string) {
  const value = String(form.get(name) ?? '').trim()
  const unit = String(form.get(name + 'Unit') ?? '').trim()
  if (!value && !unit) return null
  if (!value || !unit || !Number.isFinite(Number(value)) || Number(value) < 0) {
    throw Error(`Per «${label}» inserisci un valore non negativo e la relativa unità di misura.`)
  }
  return value + ' ' + unit
}

export function FertilizationForm({ manualArea, bbchEnabled, garden, today, stockEnabled, slurryDryDefault, onSaved, onCancel }: {
  manualArea:boolean; bbchEnabled:boolean; slurryDryDefault:boolean; stockEnabled:boolean; garden: string; today: string; onSaved: (date: string, operationId: string) => void; onCancel: () => void
}) {
  const store = useFertilizerStock(garden)
  const [choosingUnits, setChoosingUnits] = useState(true)
  const [units, setUnits] = useState<PhytoUnitOption[]>([])
  const [products, setProducts] = useState<ProductLine[]>([])
  const [operatorIds, setOperatorIds] = useState<string[]>([])
  const [equipmentIds, setEquipmentIds] = useState<string[]>([])
  const [resources, setResources] = useState<{operators: DirectoryRow[]; equipment: DirectoryRow[]}>()
  const [resourceError, setResourceError] = useState('')
  const [reload, setReload] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const operationId = useRef('')
  useEffect(() => {
    let current = true
    const db = getSupabaseClient()
    if (!db) { setResourceError('Anagrafiche non disponibili.'); return }
    setResourceError('')
    Promise.all([directoryRows(db, garden, 'farm_operators'), directoryRows(db, garden, 'farm_equipment')])
      .then(([operators, equipment]) => { if (current) setResources({operators, equipment}) })
      .catch(cause => { if (current) setResourceError(registryError(cause)) })
    return () => { current = false }
  }, [garden, reload])

  const {user}=useAuth()
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current) return
    const values = new FormData(event.currentTarget)
    pending.current = true
    setBusy(true)
    setError('')
    try {
      if (!store.data || !resources || !units.length || !products.length) {
        throw Error('Seleziona almeno una unità produttiva e un fertilizzante.')
      }
      operationId.current ||= crypto.randomUUID()
      const named = (ids: string[], rows: Named[]) => ids.map(id => {
        const row = rows.find(row => row.id === id)
        if (!row) throw Error('Una voce selezionata non è più disponibile. Verifica le anagrafiche.')
        return {id, name: row.name}
      })
      const input: NotebookFertilizationInput = {
        operationId: operationId.current, gardenId: garden, date: String(values.get('date') ?? ''),
        productionUnitIds: units.map(u => u.id), operatorIds, equipmentIds,
        products: products.map((line, index) => {
          if (line.manualName !== undefined) {
            if (stockEnabled || !line.unit || !line.manualName.trim()) throw Error('Verifica il nome del fertilizzante e la gestione del magazzino.')
            return {inventoryId: line.inventoryId, movementId: index === 0 ? operationId.current : line.movementId,
              manualName: line.manualName.trim(), unit: line.unit, quantity: Number(line.quantity)}
          }
          const row = store.data!.rows.find(r => r.id === line.inventoryId)
          const unit = fertilizerUnits.find(value => value === row?.quantity_unit)
          if (!unit || store.data!.blocked.has(line.inventoryId)) throw Error('Verifica la voce di magazzino selezionata.')
          return {inventoryId: line.inventoryId, movementId: index === 0 ? operationId.current : line.movementId,
            quantity: Number(line.quantity), unit,
            ...(line.liquidSlurry && !line.dryBasis ? {liquidSlurry:true} : {}),
            ...(line.liquidSlurry && line.dryBasis ? {slurryDryAnalysis:Object.fromEntries(
              ['dryPercent','densityKgL','nitrogen','phosphorus','potassium'].flatMap(key=>{
                const value=values.get(key+'-'+line.inventoryId)
                return typeof value==='string' && value!=='' ? [[key,Number(value)]] : []
              })
            )} : {})}
        }),
        ...(bbchEnabled ? readBbch(values) : {}),
        ...(!manualArea && values.has('wholeSelectedArea') ? {effectiveAreaSqm:selectedAreaSqm(units)} : {}),
        ...(manualArea && values.get('effectiveAreaSqm')?{effectiveAreaSqm:Number(values.get('effectiveAreaSqm'))}:{}),
        applicationMethod: String(values.get('method') ?? '') || null,
        waterVolume: readWater(values, 'waterVolume', 'Volume d’acqua impiegato'),
        totalWater: readWater(values, 'totalWater', 'Totale acqua utilizzata'),
        notes: String(values.get('notes') ?? '').trim() || null,
      }
      const maximum = selectedAreaSqm(units)
      if (maximum !== undefined && input.effectiveAreaSqm !== undefined && input.effectiveAreaSqm > maximum) {
        throw Error('La superficie supera quella selezionata (' + maximum.toLocaleString('it-IT') + ' m²).')
      }
      await verifyCycleCoverage(user?.id,garden,input.productionUnitIds,input.date)
      await store.registerApplication(input, {
        productionUnits: units.map(({id, name}) => ({id, name})),
        operators: named(operatorIds, resources.operators), equipment: named(equipmentIds, resources.equipment),
      }, today, stockEnabled)
      onSaved(input.date, input.operationId)
    } catch (cause) {
      setError(registryError(cause))
    } finally { pending.current = false; setBusy(false) }
  }

  return <section className="mt-4 space-y-4">
    <h3 className="text-lg font-semibold">Nuova fertilizzazione</h3>
    {choosingUnits && <PhytoProductionUnits gardenId={garden} selected={units}
      onProceed={selection => {setUnits(selection); setChoosingUnits(false)}} />}
    <form hidden={choosingUnits} onSubmit={submit}>
      <fieldset disabled={busy || choosingUnits} className="space-y-5">
        <label className="block font-semibold">Data dell’operazione
          <input name="date" className={control} type="date" max={today} required />
        </label>
        <div><h4 className="font-semibold">Unità produttive</h4>
          <ul>{units.map(unit => <li key={unit.id}>{unit.name}{unit.code && ` · ${unit.code}`}</li>)}</ul>
          <button type="button" className="underline" onClick={() => setChoosingUnits(true)}>Modifica selezione</button>
        </div>
        <fieldset><legend className="font-semibold">Fertilizzanti</legend>
          {!stockEnabled && <p>Gestione magazzino disattivata. La registrazione conserva le quantità impiegate senza scaricarle.</p>}
          {store.error ? <p role="alert">{store.error} <button type="button" onClick={store.refresh}>Riprova</button></p> : !store.data ?
            <p role="status">Caricamento delle giacenze…</p> : <>
              {stockEnabled && !store.data.rows.some(row => row.quantity > 0) && <p>Nessun fertilizzante in giacenza.</p>}
              {store.data.rows.filter(row => !stockEnabled || row.quantity > 0 || products.some(p => p.inventoryId === row.id)).map(row => {
                const line = products.find(p => p.inventoryId === row.id)
                const unavailable = store.data!.blocked.has(row.id) || !fertilizerUnits.some(unit => unit === row.quantity_unit)
                return <div key={row.id} className="space-y-2 border-b py-2">
                  <label className="flex items-center gap-2"><input type="checkbox" disabled={!line && unavailable} checked={!!line}
                    onChange={event => {
                      if (event.target.checked) {
                        const next = {inventoryId: row.id, movementId: crypto.randomUUID(), quantity: ''}
                        setProducts(previous => [...previous, next])
                      } else setProducts(previous => previous.filter(p => p.inventoryId !== row.id))
                    }} />{row.fertilizer_name} · {row.quantity.toLocaleString('it-IT', {maximumFractionDigits: 2})} {row.quantity_unit}{unavailable && ' · Da verificare'}</label>
                  {line && <label className="block">Quantità impiegata di {row.fertilizer_name} ({row.quantity_unit})
                    <input className={control} type="number" name={'quantity-' + row.id} min="0.01" step="0.01" required
                      value={line.quantity} onChange={event => {
                        const quantity = event.target.value
                        setProducts(previous => previous.map(p => p.inventoryId === row.id ? {...p, quantity} : p))
                      }} />
                  </label>}
                  {line && <label className="block"><input type="checkbox" checked={!!line.liquidSlurry}
                    onChange={event=>{const liquidSlurry=event.target.checked
                      setProducts(previous=>previous.map(p=>p===line?{...p,liquidSlurry,dryBasis:liquidSlurry && slurryDryDefault}:p))}}/>
                    {' '}Refluo liquido</label>}
                  {line?.liquidSlurry && <label className="block"><input type="checkbox" checked={!!line.dryBasis}
                    onChange={event=>{const dryBasis=event.target.checked
                      setProducts(previous=>previous.map(p=>p===line?{...p,dryBasis}:p))}}/>
                    {' '}Titoli NPK sulla sostanza secca</label>}
                  {line?.liquidSlurry && line.dryBasis && <fieldset className="grid gap-2 sm:grid-cols-2"><legend>Analisi di {row.fertilizer_name}</legend>
                    {[['dryPercent','Sostanza secca sul tal quale (%)'],
                      ...(['L','ml'].includes(row.quantity_unit)?[['densityKgL','Densità del refluo (kg/L)']]:[]),
                      ['nitrogen','N sul secco (%)'],['phosphorus','P elementare sul secco (%)'],['potassium','K elementare sul secco (%)']
                    ].map(([key,label])=><label key={key}>{label}<input className={control} name={key+'-'+row.id}
                      type="number" step="any" min="0" max={key==='densityKgL'?undefined:100}/></label>)}
                    <p className="text-sm">Lascia vuoti i dati che mancano nell’analisi. In stampa gli apporti non determinabili riportano «n.d.».</p>
                  </fieldset>}
                </div>
              })}
              {!stockEnabled && <>
                {products.filter(line => line.manualName !== undefined).map(line => {
                  const update = (patch: Partial<ProductLine>) => setProducts(previous =>
                    previous.map(p => p.inventoryId === line.inventoryId ? {...p, ...patch} : p))
                  return <div key={line.inventoryId} className="space-y-2 border-b py-2">
                    <label className="block">Nome del fertilizzante<input className={control} required maxLength={200}
                      value={line.manualName} onChange={event => update({manualName: event.target.value})}/></label>
                    <label className="block">Quantità impiegata<input className={control} required type="number" step="0.01" min="0.01"
                      value={line.quantity} onChange={event => update({quantity: event.target.value})}/></label>
                    <label className="block">Unità di misura<select className={control} required value={line.unit ?? ''}
                      onChange={event => update({unit: fertilizerUnits.find(unit => unit === event.target.value)})}>
                      <option value="">Seleziona unità</option>
                      {fertilizerUnits.map(unit => <option key={unit}>{unit}</option>)}
                    </select></label>
                    <button className={secondary} type="button" onClick={() => setProducts(rows => rows.filter(p => p !== line))}>Rimuovi fertilizzante</button>
                  </div>
                })}
                <button type="button" className={secondary} onClick={() => {
                  // The snapshot uses a stable line key even when there is no inventory record.
                  const line = {inventoryId: crypto.randomUUID(), movementId: crypto.randomUUID(), manualName: '', quantity: ''}
                  setProducts(rows => [...rows, line])
                }}>Aggiungi fertilizzante senza magazzino</button>
              </>}
              <Link className="underline" href={notebookHref({garden, tab: 'Magazzino', detail: 'fertilizzanti'})} target="_blank" rel="noreferrer">Apri magazzino fertilizzanti</Link>
            </>}
        </fieldset>
        {bbchEnabled && <NotebookBbchField/>}
        {manualArea ? <label>Superficie effettiva complessiva (m²)<input className={control} name="effectiveAreaSqm" type="number" step="any" min="0"/></label> : <WholeAreaField key={units.map(u=>u.id).join()} area={selectedAreaSqm(units)}/>}
        <WaterAmount name="waterVolume" label="Volume d’acqua impiegato" />
        <WaterAmount name="totalWater" label="Totale acqua utilizzata" />
        <label className="block">Modalità di applicazione<select name="method" className={control}>
          <option value="">Non indicata</option>{Object.entries(fertilizerMethods).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select></label>
        {resourceError ? <p role="alert">{resourceError} <button type="button" onClick={() => setReload(n => n + 1)}>Riprova</button></p> :
          resources ? <>
            <ResourceChoices title="Attrezzature" rows={resources.equipment} selected={equipmentIds} onChange={setEquipmentIds} />
            <ResourceChoices title="Operatori" rows={resources.operators} selected={operatorIds} onChange={setOperatorIds} />
          </> : <p role="status">Caricamento di attrezzature e operatori…</p>}
        <label className="block">Nota<textarea name="notes" className={control} rows={3} /></label>
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <button type="submit" className={primary} disabled={!products.length || !resources || !store.data}>Registra operazione</button>
      </fieldset>
    </form>
    <button type="button" className={secondary} disabled={busy} onClick={onCancel}>Torna all’elenco</button>
  </section>
}
