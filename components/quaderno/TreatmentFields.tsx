'use client'

import { PhytoBatchFields } from './PhytoBatchFields'
import Link from 'next/link'
import { directoryTab } from '@/services/notebookDirectory'
import { notebookHref } from '@/services/workspaceNavigation'
import { ProductStatus } from './MinistryCatalog'
import { catalogNumber } from '@/services/ministryCatalog'
import { useEffect, useState } from 'react'
import { eppoCandidates, eppoCrops, resolveEppo } from '@/data/eppoCrops'
import { useStorage } from '@/packages/core/hooks/useStorage'
import { latestBbch } from '@/services/treatmentCompletenessService'
import type { NutritionTreatment, TreatmentProduct } from '@/types/nutrition'
import type { FieldRow, PhytoInventoryItemDB } from '@/types'
import { FarmResources } from './FarmResources'
import { control } from './FarmProfileForm'
import { treatmentWaterModes, type TreatmentWaterMode } from '@/services/treatmentWater'
import { IDENTIFICATION_METHODS, SEED_UNITS, SURFACE_TYPES, USE_TYPES } from '@/services/qdcaCompliance'

const choices = Object.entries(eppoCrops).sort((a,b)=>a[1][0].localeCompare(b[1][0],'it'))
export function TreatmentFields({ bbchEnabled, stockEnabled, gardenId, form, product, change, disabled, fieldError }: {
  bbchEnabled:boolean; stockEnabled:boolean; gardenId:string; form:Partial<NutritionTreatment>; product?:Pick<TreatmentProduct,'name'|'registrationNumber'|'targetPests'|'targetDiseases'|'targetWeeds'>
  change:(patch:Partial<NutritionTreatment>)=>void; disabled:boolean; fieldError?:(key:import('@/services/treatmentCompletenessService').TreatmentRequiredField)=>React.ReactNode
}) {
  const { storageProvider: storage } = useStorage()
  const [rows,setRows]=useState<FieldRow[]>([])
  const [inventory,setInventory]=useState<PhytoInventoryItemDB[]>([])
  const [error,setError]=useState('')
  const [observation,setObservation]=useState<{scope:string; value?:number}>()
  const plants = form.plantIds?.join(',') ?? ''
  const date = form.actualApplicationDate || form.scheduledDate || ''
  const crop = rows.find(row=>row.id===form.fieldRowId)?.cultivar ?? ''
  const scope = [gardenId,form.fieldRowId,plants,date].join(':')
  const suggested = observation?.scope === scope ? observation.value : undefined
  const guess = resolveEppo(crop)
  useEffect(()=>{
    if (!disabled && guess && form.eppoCode === undefined) change({eppoCode:guess})
  },[guess,disabled,form.eppoCode,change])
  useEffect(()=>{
    if (bbchEnabled && !disabled && suggested !== undefined && form.bbchStage === undefined) change({bbchStage:suggested})
  },[bbchEnabled,suggested,disabled,form.bbchStage,change])
  useEffect(()=>{
    let active=true
    Promise.all([storage.getFieldRows(gardenId),storage.getPhytoInventory(gardenId)]).then(([r,i])=>{
      if(active){setRows(r);setInventory(i)}
    }).catch(()=>{if(active)setError('Filari o giacenze non disponibili.')})
    return ()=>{active=false}
  },[storage,gardenId])
  useEffect(()=>{
    let active=true
    setObservation(undefined)
    if (bbchEnabled && (form.fieldRowId || plants)) {
      const ids=plants.split(',').filter(Boolean)
      const scopes = [...(form.fieldRowId ? [{fieldRowId:form.fieldRowId}] : []),...ids.map(plantId=>({plantId}))]
      Promise.all(scopes.map(scope=>storage.getPhenologyObservations?.(gardenId,scope) ?? [])).then(groups=>{
        if(active)setObservation({scope,value:latestBbch(groups.flat(),date,form.fieldRowId,ids)})
      }).catch(()=>{if(active)setError('Osservazioni BBCH non disponibili.')})
    }
    return ()=>{active=false}
  },[bbchEnabled,storage,gardenId,form.fieldRowId,plants,date,scope])
  const registration = product?.registrationNumber?.trim()
  const productName = product?.name.trim().toLowerCase()
  const matchingLots = inventory.filter(lot => {
    if (!product || lot.garden_id !== gardenId) return false
    const lotRegistration = lot.registration_number?.trim()
    if (registration && lotRegistration) return catalogNumber(lotRegistration) === catalogNumber(registration)
    return lot.product_name.trim().toLowerCase() === productName
  })
  const { actualCoverage, waterVolumeHlPerHa } = form
  const calculatedWaterHl = actualCoverage != null && actualCoverage >= 0 &&
    waterVolumeHlPerHa != null && waterVolumeHlPerHa >= 0
    ? Number(((actualCoverage / 10_000) * waterVolumeHlPerHa).toPrecision(12)) : undefined
  const suggestions=[...new Set([...(product?.targetPests??[]),...(product?.targetDiseases??[]),...(product?.targetWeeds??[])])]
  return <fieldset disabled={disabled} className="grid min-w-0 gap-4 rounded-xl border border-green-200 bg-green-50 p-4 text-sm sm:grid-cols-2">
    <legend className="px-1 font-semibold text-green-900">Registro fitosanitario</legend>
    <Link className="underline sm:col-span-2" target="_blank" rel="noreferrer" href={notebookHref({garden:gardenId,tab:directoryTab,year:Number(date.slice(0,4))||new Date().getFullYear()})}>Apri anagrafiche e documenti in una nuova scheda</Link>
    {error && <p role="alert" className="text-red-800 sm:col-span-2">{error}</p>}
    {product?.registrationNumber && <ProductStatus number={product.registrationNumber}/>}
    {!form.productionUnitIds?.length && <label>Filare<select className={control} value={form.fieldRowId ?? ''} onChange={e=>{
      const row=rows.find(r=>r.id===e.target.value)
      change({fieldRowId:row?.id ?? '',zoneId:row?.zoneId ?? '',eppoCode:undefined,...(bbchEnabled?{bbchStage:undefined}:{})})
    }}><option value="">Nessun filare</option>{rows.map(r=><option key={r.id} value={r.id}>{r.name} {r.cultivar}</option>)}</select></label>}
    <label>Coltura EPPO<select name="eppo" className={control} value={form.eppoCode ?? ''} onChange={e=>change({eppoCode:e.target.value || null})}>
      <option value="">{eppoCandidates(crop).length>1 ? 'Più colture possibili, scegli' : 'Seleziona coltura'}</option>
      {choices.map(([code,names])=><option key={code} value={code}>{names.join(' / ')} · {code}</option>)}
    </select>{fieldError?.('eppo_code')}</label>
    {form.useType==='ambiente_chiuso' && !form.eppoCode && <label>Situazione trattata in assenza di coltura
      <input className={control} placeholder="Es. deposito vuoto, livelli 1 e 2" value={form.applicationContext?.situation??''}
        onChange={e=>change({applicationContext:{...form.applicationContext,situation:e.target.value}})}/>
    </label>}
    <details className="sm:col-span-2">
      <summary>Pertinenza di ora e stadio BBCH</summary>
      <p>Indica la fonte verificata per questo impiego. Un dato richiesto ma assente resta da completare.</p>
      {(['time','stage'] as const).map(key=><label key={key}>{key==='time'?'Ora iniziale':'Stadio della coltura'}
        <select className={control} value={form.applicationContext?.[key]??''}
          onChange={e=>change({applicationContext:{...form.applicationContext,[key]:e.target.value||undefined}})}>
          <option value="">Regola del modulo</option><option value="required">Richiesto</option>
          <option value="na">Non pertinente</option><option value="review">Da verificare</option>
        </select>
      </label>)}
      <label>Fonte o motivo<input className={control} value={form.applicationContext?.reason??''}
        onChange={e=>change({applicationContext:{...form.applicationContext,reason:e.target.value}})}/></label>
    </details>
    <label>Avversità bersaglio<input className={control} list="target-pests" value={form.targetPest ?? ''} onChange={e=>change({targetPest:e.target.value})}/>
      <datalist id="target-pests">{suggestions.map(v=><option value={v} key={v}/>)}</datalist>{fieldError?.('target_pest')}</label>
    {bbchEnabled && <label>Stadio BBCH<input name="bbch" className={control} type="number" min={0} max={99} value={form.bbchStage ?? ''} onChange={e=>change({bbchStage:e.target.value===''?null:Number(e.target.value)})}/>
      {suggested!==undefined && <span>Ultima osservazione entro 14 giorni · {suggested}</span>}</label>}
    <FarmResources garden={gardenId} year={Number(date.slice(0,4)) || new Date().getFullYear()} kind="farm_operators" applied={date} value={form.farmOperatorId} onChange={(farmOperatorId,operatorName)=>change({farmOperatorId,operatorName,operatorId:undefined})} disabled={disabled}/>
    {!form.farmOperatorId && <p className="text-sm text-gray-600">Indica chi ha eseguito il lavoro. Per associare il patentino di un altro operatore selezionalo dall’elenco.</p>}
    <label>Nome dell’operatore<input className={control} value={form.operatorName??''}
      readOnly={!!form.farmOperatorId&&!!form.operatorName}
      onChange={event=>change({operatorName:event.target.value})}/>{fieldError?.('operator_name')}</label>
    <FarmResources garden={gardenId} year={Number(date.slice(0,4)) || new Date().getFullYear()} kind="farm_equipment" value={form.equipmentId} onChange={equipmentId=>change({equipmentId})} disabled={disabled}/>
    {form.phytoBatch ? null : stockEnabled ? <div>
      <label>Lotto da scaricare<select name="inventoryId" className={control} value={form.inventoryId??''} onChange={e=>change({inventoryId:e.target.value||null})}>
        <option value="">Automatico se univoco</option>
        {matchingLots.map(lot => <option key={lot.id} value={lot.id}>{lot.product_name} · {lot.lot_code || lot.id.slice(0,8)} · {lot.quantity} {lot.quantity_unit || lot.unit}</option>)}
      </select></label>
      {!form.inventoryId && matchingLots.length > 1 && <p role="status" className="mt-1 text-amber-900">
        Corrispondono {matchingLots.length} lotti. Seleziona un lotto per lo scarico. In automatico il trattamento verrà registrato con lo scarico sospeso.
      </p>}
    </div> : <p>Gestione magazzino disattivata. Il trattamento viene registrato senza scarico.</p>}
    <PhytoBatchFields lots={inventory.filter(lot=>lot.garden_id===gardenId)} registration={registration} stock={stockEnabled}
      value={form.phytoBatch} initialLot={form.inventoryId} disabled={disabled} change={phytoBatch=>change({phytoBatch})}/>
    <label>Tipo di utilizzo<select name="useType" className={control} value={form.useType??'superfici'} onChange={e=>change({applicationContext:null,actualCoverage:undefined,dosageUnit:'',dosage:undefined,useType:e.target.value==='superfici'?null:e.target.value,surfaceType:null,structureRef:null,structureVolumeM3:null,structureSurfaceM2:null,seedQuantity:null,seedQuantityUnit:null,seedLotCode:null})}>
      {Object.entries(USE_TYPES).map(([k,v])=><option key={k} value={k}>{v}</option>)}
    </select></label>
    <label>Metodo di identificazione area<select name="areaIdentificationMethod" className={control} value={form.areaIdentificationMethod??''} onChange={e=>change({areaIdentificationMethod:e.target.value||null})}>
      <option value="">Non indicato</option>{Object.entries(IDENTIFICATION_METHODS).map(([k,v])=><option key={k} value={k}>{v}</option>)}
    </select></label>
    {(!form.useType || form.useType==='superfici') && <label>Tipo di superficie<select name="surfaceType" className={control} value={form.surfaceType??''} onChange={e=>change({surfaceType:e.target.value||null})}>
      <option value="">Non indicato</option>{Object.entries(SURFACE_TYPES).map(([k,v])=><option key={k} value={k}>{v}</option>)}
    </select></label>}
    {form.useType==='ambiente_chiuso' && <>
      <label>Numero deposito o serra<input name="structureRef" className={control} maxLength={80} value={form.structureRef??''} onChange={e=>change({structureRef:e.target.value||null})}/></label>
      <label>Volume della struttura (m³)<input name="structureVolumeM3" className={control} type="number" min="0.001" step="any" value={form.structureVolumeM3??''} onChange={e=>change({structureVolumeM3:e.target.value?Number(e.target.value):null})}/></label>
      <label>Oppure superficie (m²)<input name="structureSurfaceM2" className={control} type="number" min="0.001" step="any" value={form.structureSurfaceM2??''} onChange={e=>change({structureSurfaceM2:e.target.value?Number(e.target.value):null})}/></label>
    </>}
    {form.useType==='sementi' && <>
      <label>Quantità di sementi trattata<input name="seedQuantity" className={control} type="number" min="0.001" step="any" value={form.seedQuantity??''} onChange={e=>change({seedQuantity:e.target.value?Number(e.target.value):null})}/></label>
      <label>Unità delle sementi<select name="seedQuantityUnit" className={control} value={form.seedQuantityUnit??''} onChange={e=>change({seedQuantityUnit:e.target.value||null})}>
        <option value="">Non indicato</option>{Object.entries(SEED_UNITS).map(([k,v])=><option key={k} value={k}>{v}</option>)}
      </select></label>
      <label>Lotto delle sementi (se presente)<input name="seedLotCode" className={control} maxLength={80} value={form.seedLotCode??''} onChange={e=>change({seedLotCode:e.target.value||null})}/></label>
    </>}
    <label>Volume d’acqua impiegato
      <select className={control} name="waterApplicationMode" value={form.waterApplicationMode ?? ''}
        onChange={e => change({waterApplicationMode: (e.target.value || null) as TreatmentWaterMode | null})}>
        <option value="">Non indicato</option>
        {Object.entries(treatmentWaterModes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    <label>Volume per ettaro (hL/ha)
      <input className={control} name="waterVolumeHlPerHa" type="number" min="0" step="any"
        value={form.waterVolumeHlPerHa ?? ''} onChange={e => change({waterVolumeHlPerHa: e.target.value === '' ? null : e.target.valueAsNumber})}/>
    </label>
    <label>Totale acqua utilizzata (hL)
      <input className={control} name="totalWaterHl" type="number" min="0" step="any"
        value={form.totalWaterHl ?? ''} onChange={e => change({totalWaterHl: e.target.value === '' ? null : e.target.valueAsNumber})}/>
    </label>
    {!disabled && form.waterApplicationMode !== 'none' && calculatedWaterHl != null && Number.isFinite(calculatedWaterHl) &&
      <button type="button" className="self-end justify-self-start underline" onClick={() => change({totalWaterHl: calculatedWaterHl})}>
        Usa totale calcolato ({calculatedWaterHl.toLocaleString('it-IT', {maximumSignificantDigits: 12})} hL)
      </button>}
    <label>Volume effettivo miscela (L)<input className={control} type="number" min="0.001" step="any" value={form.mixtureLiters??''} onChange={e=>change({mixtureLiters:e.target.value?Number(e.target.value):null})}/></label>
  </fieldset>
}
