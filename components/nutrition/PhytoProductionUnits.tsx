'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useStorage } from '@/packages/core/hooks/useStorage'
import { loadProductionCycles } from '@/services/productionCycleStorage'
import { notebookHref } from '@/services/workspaceNavigation'
import { control, primary, registryError, secondary } from '@/components/quaderno/FarmProfileForm'
import { matchesUnitCrop, phytoUnitOptions, type PhytoUnitOption } from '@/services/cultivationPlan'

export function PhytoProductionUnits({ gardenId, selected, onProceed }: {
  gardenId: string
  selected: PhytoUnitOption[]
  onProceed: (units: PhytoUnitOption[]) => void
}) {
  const { storageProvider } = useStorage()
  const [options, setOptions] = useState<PhytoUnitOption[]>()
  const [error, setError] = useState('')
  const [cycleError, setCycleError] = useState(false)
  const [revision, setRevision] = useState(0)
  const [ids, setIds] = useState(() => new Set(selected.map(unit => unit.id)))
  const [query, setQuery] = useState('')
  const [crop, setCrop] = useState('')
  const [variety, setVariety] = useState('')

  useEffect(() => {
    let current = true
    setError('')
    setOptions(undefined)
    setCycleError(false)
    Promise.all([storageProvider.getFarmParcels(gardenId), storageProvider.getFieldRows(gardenId),
      storageProvider.getGardenZones(gardenId), storageProvider.getPlantingBatches(gardenId),
      storageProvider.persistenceKind === 'cloud' ? loadProductionCycles(gardenId).catch(() => null) : Promise.resolve([])])
      .then(([parcels, rows, zones, batches, cycles]) => {
        if (!current) return
        setCycleError(cycles === null)
        setOptions(phytoUnitOptions(parcels, rows, zones, batches, cycles ?? []))
      })
      .catch(cause => { if (current) setError(registryError(cause)) })
    return () => { current = false }
  }, [gardenId, storageProvider, revision])

  if (error) return <p role="alert">{error} <button type="button" className={secondary} onClick={() => setRevision(n => n + 1)}>Riprova</button></p>
  if (!options) return <p role="status">Caricamento delle unità produttive…</p>
  if (!options.length) return <div className="space-y-3">
    <p>Nessuna unità produttiva censita per questo orto.</p>
    <button type="button" className="underline" onClick={()=>onProceed([])}>Sementi o ambiente chiuso senza appezzamento</button>
    <Link className="underline" href={notebookHref({ garden: gardenId, tab: 'Piano di coltivazione', detail: 'unita' })}>Apri le unità produttive del piano di coltivazione</Link>
  </div>

  const search = query.trim().toLocaleLowerCase('it')
  const crops = [...new Set(options.flatMap(unit => unit.crops))].sort()
  const varieties = [...new Set(options.flatMap(unit => crop
    ? unit.cropVarieties?.filter(pair=>pair.crop===crop).map(pair=>pair.variety) ?? []
    : unit.varieties))].sort()
  const visible = options.filter(unit => `${unit.name} ${unit.code || ''}`.toLocaleLowerCase('it').includes(search) &&
    matchesUnitCrop(unit, crop, variety))
  const selectedUnits = options.filter(unit => ids.has(unit.id))

  return <section className="space-y-4">
    <h3 className="font-semibold">Seleziona le unità produttive</h3>
    {cycleError ? <p role="alert">Non è stato possibile leggere le colture del piano. <button type="button" className="underline" onClick={()=>setRevision(n=>n+1)}>Riprova</button></p>
      : !crops.length && <p>Puoi selezionare il campo anche senza una coltura indicata. Per aggiungerla, apri le{' '}
        <Link className="underline" href={notebookHref({garden:gardenId,tab:'Piano di coltivazione',detail:'unita'})}>unità produttive del piano di coltivazione</Link>.</p>}
    <div className="grid gap-3 sm:grid-cols-3">
      <label>Nome o codice PCG<input className={control} value={query} onChange={e => setQuery(e.target.value)} /></label>
      {crops.length > 0 && <label>Filtra per coltura<select className={control} value={crop} onChange={e => { setCrop(e.target.value); setVariety('') }}>
        <option value="">Tutte</option>{crops.map(value => <option key={value}>{value}</option>)}
      </select></label>}
      {varieties.length > 0 && <label>Filtra per varietà<select className={control} value={variety} onChange={e => setVariety(e.target.value)}>
        <option value="">Tutte</option>{varieties.map(value => <option key={value}>{value}</option>)}
      </select></label>}
    </div>
    {!visible.length && <p>Nessuna unità produttiva corrisponde ai filtri.</p>}
    <ul className="divide-y">{visible.map(unit => <li key={unit.id}>
      <label className="flex items-start gap-3 py-3">
        <input type="checkbox" className="mt-1" checked={ids.has(unit.id)} onChange={e => {
          const checked = e.target.checked
          setIds(previous => {
            const next = new Set(previous)
            if (checked) next.add(unit.id)
            else next.delete(unit.id)
            return next
          })
        }}/>
        <span><strong>{unit.name}</strong>{unit.code && ` · ${unit.code}`}
          <span className="block text-sm text-gray-600">{[unit.municipality && `Comune: ${unit.municipality}`, unit.crops.join(', '), unit.varieties.join(', '),
            `${Number(unit.hectares).toLocaleString('it-IT')} ha`].filter(Boolean).join(' · ')}</span>
        </span>
      </label>
    </li>)}</ul>
    <button type="button" className="text-sm underline" onClick={()=>onProceed([])}>Sementi o ambiente chiuso senza appezzamento</button>
    <div className="flex items-center justify-between gap-3">
      <span aria-live="polite">Unità selezionate: {selectedUnits.length}</span>
      <button type="button" className={primary} disabled={!selectedUnits.length} onClick={() => onProceed(selectedUnits)}>Procedi</button>
    </div>
  </section>
}
