'use client'

import {inCampaign,type CampaignPeriod} from '@/services/notebookCampaign'
import { useState } from 'react'
import type { ElaborationEntry } from '@/services/notebookOperationEntries'
import { matchesNotebookParcel } from '@/services/campaignNotebookService'
import {
  estimateIrrigationOperationEconomics, estimateIrrigationWaterCost, estimateMechanicalOperationEconomics, estimateTreatmentOperationEconomics,
} from '@/services/agronomicOperationalEconomicsService'
import type { PhytoInventoryItemDB, TreatmentRecordDB } from '@/types'
import { control } from './FarmProfileForm'

const euros = new Intl.NumberFormat('it-IT', {style:'currency',currency:'EUR'})
const value = (raw: unknown) => typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? raw : undefined

function cost(entry: ElaborationEntry, inventory: PhytoInventoryItemDB[]) {
  const d = entry.details
  if (entry.kind === 'Irrigazione') {
    const litersApplied = value(d.liters_applied)
    const durationMinutes = value(d.duration_minutes)
    const method = [ 'Manual', 'Automatic', 'Timer' ].find(item => item === d.method)
    if (litersApplied != null && durationMinutes != null && method) {
      return estimateIrrigationOperationEconomics({litersApplied,durationMinutes,method:method as 'Manual'|'Automatic'|'Timer'})
    }
  }
  if (entry.kind === 'Lavorazione' && typeof d.equipment_type === 'string') {
    const area = value(d.area_m2)
    const duration = value(d.duration_minutes)
    if (area || duration) return estimateMechanicalOperationEconomics({
      area_m2: area ?? 0, equipment_type: d.equipment_type, operator_name: '',
      work_metadata: {durationMinutes:duration},
    })
  }
  if (entry.kind === 'Trattamento' && typeof d.product_name === 'string' && typeof d.method === 'string' &&
    typeof d.dosage_unit === 'string' && value(d.dosage) && value(d.area_treated)) {
    const units: Record<string, TreatmentRecordDB['dosage_unit']> = {
      g:'g',kg:'kg',ml:'ml',l:'L','kg/ha':'kg_per_ha','l/ha':'l_per_ha',kg_per_ha:'kg_per_ha',l_per_ha:'l_per_ha',
    }
    const unit = units[d.dosage_unit.toLowerCase()]
    if (unit) return estimateTreatmentOperationEconomics({
      product_name: d.product_name, dosage: Number(d.dosage), dosage_unit: unit,
      area_treated: Number(d.area_treated), method: d.method as TreatmentRecordDB['method'],
    }, inventory.filter(item => item.product_name===d.product_name && item.lot_code===d.product_lot_code))
  }
}

export function NotebookCropCosts({ year, period, parcel, entries, inventory }: {
  year: number; period:CampaignPeriod; parcel: string; entries: ElaborationEntry[]; inventory: PhytoInventoryItemDB[]
}) {
  const [crop,setCrop] = useState('')
  const operations = entries.filter(entry => inCampaign(entry.date,period) &&
    !entry.details.voided_at && (!parcel || matchesNotebookParcel(entry,parcel)))
  operations.sort((a,b)=>a.date.localeCompare(b.date)||a.sourceId.localeCompare(b.sourceId))
  const crops = [...new Set(operations.map(entry => entry.crop).filter(Boolean))].sort()
  const rows = operations.filter(entry => !crop || entry.crop === crop)
    .map(entry => {
      const liters = entry.details.unit === 'm³' && typeof entry.details.quantity === 'number'
        ? value(entry.details.quantity * 1000) : value(entry.details.liters_applied)
      const waterCost = entry.kind === 'Irrigazione' && liters !== undefined ? estimateIrrigationWaterCost(liters) : undefined
      return {entry,cost:cost(entry,inventory),waterCost}
    })
  const valued = rows.filter(row => row.cost)
  const total = valued.reduce((sum,row) => sum + (row.cost?.estimatedCost ?? 0), 0)

  return <section className="space-y-4">
    <h2 className="text-xl font-semibold">Calcolo costi colturali</h2>
    <p className="text-sm">Stima di trattamenti, irrigazioni e lavorazioni con dati utilizzabili nella campagna {year}.</p>
    <label className="block max-w-sm">Coltura<select className={control} value={crop} onChange={event => setCrop(event.target.value)}>
      <option value="">Tutte</option>{crops.map(item => <option key={item}>{item}</option>)}
    </select></label>
    <p><strong>Totale stimato {valued.length ? euros.format(total) : '—'}</strong> · {valued.length} su {rows.length} operazioni valorizzate</p>
    {rows.length ? <ul className="divide-y">{rows.map(({entry,cost,waterCost}) => <li key={entry.sourceTable+':'+entry.sourceId+':'+entry.kind} className="py-2">
      <strong>{entry.date} · {entry.kind} · {entry.title}</strong>
      <p>{entry.crop || 'Coltura non indicata'} · {cost ? euros.format(cost.estimatedCost) : 'Costo non stimato'}</p>
      {entry.kind === 'Irrigazione' && <p>{[entry.parcel,entry.details.method,
        entry.details.unit === 'm³' && entry.details.quantity != null ? entry.details.quantity+' m³' :
          entry.details.liters_applied != null ? entry.details.liters_applied+' L' : '',entry.details.notes].filter(Boolean).join(' · ')}</p>}
      {!cost && waterCost !== undefined && <p>Stima della sola acqua {euros.format(waterCost)} · esclusa dal totale delle operazioni valorizzate.</p>}
      {cost && <p className="text-sm text-gray-600">{cost.rationale.join(' ')}</p>}
    </li>)}</ul> : <p>Nessuna operazione per i criteri selezionati.</p>}
  </section>
}
