import type { SupabaseClient } from '@supabase/supabase-js'
import type { NotebookEntry, NotebookData } from './campaignNotebookService'
import { planPages } from './cultivationPlan'
import { isOperationWaterField, notebookOperationForms } from './notebookOperationForms'

export function loadOperationRecords(db: SupabaseClient, garden: string) {
  return planPages(offset => db.from('notebook_operation_records')
    .select('id,operation,occurred_on,parcel_ids,operator_ids,equipment_ids,details,notes,recorded_context')
    .eq('garden_id',garden).order('id').range(offset,offset+99))
}

// The versioned formats expose one scalar parcelId. Preserve every identity in
// the printable location when a single operation covers multiple parcels.
export function exportUnitLabel(units: {id:string;name:string}[]):string {
  return units.map(unit => units.length > 1 && unit.name !== unit.id ? `${unit.name} [${unit.id}]` : unit.name).join(', ')
}

const operationKinds:Record<string,NotebookEntry['kind']|undefined>={
  Irrigazioni:'Irrigazione',Raccolte:'Raccolta',Semine:'Semina',Trapianti:'Trapianto',Lavorazioni:'Lavorazione',
}

export type ElaborationEntry = Omit<NotebookEntry, 'kind'> & { kind: NotebookEntry['kind'] | 'Operazione' }

export function operationEntries(data:NotebookData): ElaborationEntry[] {
  const names=new Map(data.farm_parcels?.map(plot=>[plot.id,plot.name]))
  return (data.notebook_operation_records??[]).filter(row=>row.operation!=='Calcola botte').map(row=>{
    const d=row.details
    const history=row.recorded_context
    const snapshots=new Map(history?.map(item=>[item.id,item]))
    const units=row.parcel_ids.map(id=>({id,name:String(snapshots.get(id)?.name??(history?id:names.get(id))??id)}))
    const complete=!!history && units.length>0 && units.every(u=>snapshots.has(u.id))
    const commonFarm=complete && history.every(h=>h.farmId===history[0].farmId) ? history[0] : null
    const crops=complete && history.every(h=>h.crop) ? [...new Set(history.map(h=>h.crop))].join(', ') : ''
    const warnings=units.length&&!crops?['Ciclo colturale da verificare']:[]
    const labels=notebookOperationForms[row.operation]?.fields??[]
    const description=(water:boolean)=>labels.filter(([key])=>d[key]!=null && isOperationWaterField(key)===water).map(([key,label])=>
      label+' '+(typeof d[key]==='boolean'?(d[key]?'Sì':'No'):String(d[key]))).join(' · ')
    const kind=operationKinds[row.operation]??'Operazione'
    const quantity=row.operation==='Irrigazioni'?d.waterTotal:d.quantity??d.amount
    const unit=row.operation==='Irrigazioni'?'m³':d.unit??d.amountUnit
    return {date:row.occurred_on,kind,title:row.operation,
      sourceTable:'notebook_operation_records',sourceId:row.id,parcelId:units.length===1?units[0].id:'',
      parcel:exportUnitLabel(units),productionUnits:units,crop:crops,warnings,fertilization:undefined,
      details:{...(history?{production_unit_farm_id:commonFarm?.farmId??null,production_unit_farm_name:commonFarm?.farmName??null,
          production_unit_cuaa:commonFarm?.cuaa??null,
          variety:[...new Set(history.map(h=>h.variety).filter(Boolean))].join(', ')||null,recorded_cycles:history.flatMap(h=>h.cycleId?[h.cycleId]:[])}:{}),
        fraction:d.fraction,bufferAreaSqm:d.bufferAreaSqm,bbch_stage:typeof d.bbchStage==='number'?d.bbchStage:null,area_m2:typeof d.effectiveAreaSqm==='number'?d.effectiveAreaSqm:null,wholeParcel:d.wholeParcel===true,notes:row.notes,operationDetails:description(false),operationWaterDetails:description(true),product_name:typeof d.product==='string'?d.product:null,method:typeof d.method==='string'?d.method:null,
        quantity:typeof quantity==='number'?quantity:null,unit:typeof unit==='string'?unit:null,
        operator_name:row.operator_ids?.join(', ')||null,equipment_name:row.equipment_ids?.join(', ')||null} as NotebookEntry['details']}
  })
}
