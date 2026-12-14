'use client'

import {inCampaign,type CampaignPeriod} from '@/services/notebookCampaign'
import {costGroups,costKey,recordedCost,recordedTotal} from '@/services/notebookCosts'
import {NotebookCostEditor,WeightedStock,type Rate,type CostRevision} from './NotebookCostEditor'
import {directoryRows} from '@/services/notebookDirectory'
import {planPages} from '@/services/cultivationPlan'
import {planClient} from './PlanList'
import {saveLedger} from '@/services/notebookLedger'
import {useEffect,useState} from 'react'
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

export function NotebookCropCosts({ garden,readOnly,year, period, parcel, entries, inventory }: {
  garden:string;readOnly:boolean;
  year: number; period:CampaignPeriod; parcel: string; entries: ElaborationEntry[]; inventory: PhytoInventoryItemDB[]
}) {
  const [crop,setCrop] = useState('')
  const [book,setBook]=useState<{operators:Rate[];equipment:Rate[];history:Map<string,CostRevision[]>}>()
  const [error,setError]=useState(false)
  useEffect(()=>{
    let current=true
    async function read(){
      const db=planClient()
      const [prices,operators,equipment]=await Promise.all([
        planPages(offset=>db.from('notebook_supplements').select('source_table,source_id,item,revision,details')
          .eq('garden_id',garden).neq('source_table','notebook_production_dispatch_lines')
          .order('source_table').order('source_id').order('item').order('revision',{ascending:false}).range(offset,offset+99)),
        directoryRows(db,garden,'farm_operators'),directoryRows(db,garden,'farm_equipment')])
      const history=new Map<string,CostRevision[]>()
      for(const row of prices){
        const id=JSON.stringify([row.source_table,row.source_id,row.item])
        const list=history.get(id)??[]
        list.push({details:recordedCost.parse(row.details),revision:row.revision})
        history.set(id,list)
      }
      if(current)setBook({operators,equipment,history})
    }
    void read().catch(()=>{if(current)setError(true)})
    return ()=>{current=false}
  },[garden])
  const distinct=new Map(entries.map(e=>[costKey(e),e]))
  const operations = [...distinct.values()].map(e=>({...e,crop:book?.history.get(costKey(e))?.[0]?.details.crop||e.crop})).filter(entry => inCampaign(entry.date,period) &&
    !entry.details.voided_at && (!parcel || matchesNotebookParcel(entry,parcel)))
  operations.sort((a,b)=>a.date.localeCompare(b.date)||a.sourceId.localeCompare(b.sourceId))
  const crops = [...new Set(operations.map(entry => entry.crop).filter(Boolean))].sort()
  const rows = operations.filter(entry => !crop || entry.crop === crop)
    .map(entry => {
      const liters = entry.details.unit === 'm³' && typeof entry.details.quantity === 'number'
        ? value(entry.details.quantity * 1000) : value(entry.details.liters_applied)
      const waterCost = entry.kind === 'Irrigazione' && liters !== undefined ? estimateIrrigationWaterCost(liters) : undefined
      const actual=book?.history.get(costKey(entry))?.[0]
      const shared=!!parcel&&(entry.productionUnits?.length??0)>1
      return {entry,cost:shared?undefined:actual?{estimatedCost:recordedTotal(actual.details),rationale:['Consuntivo · '+actual.details.reference]}:cost(entry,inventory),waterCost,shared,actual}
    })
  const valued = rows.filter(row => row.cost)
  const total = valued.reduce((sum,row) => sum + (row.cost?.estimatedCost ?? 0), 0)

  const groups=costGroups(rows.map(r=>({entry:r.entry,amount:r.cost?.estimatedCost})))
  return <section className="space-y-4">
    <h2 className="text-xl font-semibold">Calcolo costi colturali</h2>
    <WeightedStock/>
    {error?<p role="alert">Consuntivi non disponibili. Sono visibili solo stime. Ricarica per riprovare.</p>:!book&&<p role="status">Lettura consuntivi…</p>}
    <p className="text-sm">Stima di trattamenti, irrigazioni e lavorazioni con dati utilizzabili nella campagna {year}.</p>
    <label className="block max-w-sm">Coltura<select className={control} value={crop} onChange={event => setCrop(event.target.value)}>
      <option value="">Tutte</option>{crops.map(item => <option key={item}>{item}</option>)}
    </select></label>
    <p><strong>Totale valorizzato {valued.length ? euros.format(total) : '—'}</strong> · {valued.length} su {rows.length} operazioni valorizzate</p>
    <p>{rows.filter(r=>r.actual&&!r.shared).length} consuntivi · {rows.filter(r=>!r.actual&&r.cost).length} stime</p>
    {groups.map(g=><p key={g.id}>{g.plot||'Unità non attribuita'} · {g.crop||'Coltura non indicata'} · {g.valued?euros.format(g.subtotal):'—'} · {g.perHa===null?'€/ha non determinabili':euros.format(g.perHa)+'/ha'} ({g.valued}/{g.count})</p>)}
    <p className="text-sm">Il rapporto richiede costi e superficie unica noti. Gli interventi multiunità contribuiscono solo al totale non filtrato per appezzamento.</p>
    {book&&!!rows.length&&<button className="underline" onClick={()=>saveLedger('costi-'+year,[['Unità','ID','Coltura','Operazioni','Valorizzate','Euro','m² unici','Euro/ha'],...groups.map(g=>[g.plot,g.plotId,g.crop,g.count,g.valued,g.valued?g.subtotal:null,g.sqm,g.perHa])])}>Esporta costi per unità CSV</button>}
    {rows.length ? <ul className="divide-y">{rows.map(({entry,cost,waterCost,shared}) => <li key={entry.sourceTable+':'+entry.sourceId+':'+entry.kind} className="py-2">
      <strong>{entry.date} · {entry.kind} · {entry.title}</strong>
      <p>{entry.crop || 'Coltura non indicata'} · {cost ? euros.format(cost.estimatedCost) : 'Costo non stimato'}</p>
      {entry.kind === 'Irrigazione' && <p>{[entry.parcel,entry.details.method,
        entry.details.unit === 'm³' && entry.details.quantity != null ? entry.details.quantity+' m³' :
          entry.details.liters_applied != null ? entry.details.liters_applied+' L' : '',entry.details.notes].filter(Boolean).join(' · ')}</p>}
      {!cost && waterCost !== undefined && <p>Stima della sola acqua {euros.format(waterCost)} · esclusa dal totale delle operazioni valorizzate.</p>}
      {shared&&<p>Costo non ripartito. Apri tutti gli appezzamenti per il consuntivo.</p>}
      {book&&!shared&&<NotebookCostEditor garden={garden} entry={entry} readOnly={readOnly} operators={book.operators} equipment={book.equipment}
        history={book.history.get(costKey(entry))??[]} onSaved={item=>{
          setBook(current=>{
            if(!current)return current
            const history=new Map(current.history),k=costKey(entry)
            history.set(k,[item,...(history.get(k)??[])])
            return {...current,history}
          })
          setCrop('')
        }}/>}
      {cost && <p className="text-sm text-gray-600">{cost.rationale.join(' ')}</p>}
    </li>)}</ul> : <p>Nessuna operazione per i criteri selezionati.</p>}
  </section>
}
