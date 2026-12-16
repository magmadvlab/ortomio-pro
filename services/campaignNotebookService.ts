import { preHarvestDays } from './preHarvestInterval'
import {campaignPeriod,inCampaign} from './notebookCampaign'
import { loadOperationRecords } from './notebookOperationEntries'
import type { SupabaseClient } from '@supabase/supabase-js'
import { missingQdcaFields } from './qdcaCompliance'
import { contextOf, detailOf, evidenceChecks } from './notebookChecks'
import { recordedWarning, harvestReview } from './registrationReminders'
import { isNotebookFertilizationDetails, recordedFertilizationArea, type NotebookFertilizationDetails } from './notebookFertilizationService'
import { missingTreatmentFields } from './treatmentCompletenessService'

export const kinds = ['Semina','Trapianto','Trattamento','Concimazione','Irrigazione','Lavorazione','Raccolta'] as const
export type NotebookKind = typeof kinds[number]
export type NotebookRow = Record<string, string | number | boolean | null | undefined | string[]>
export type NotebookEntry = {
  kind: NotebookKind; date: string; parcel: string; parcelId: string; crop: string; title: string
  details: NotebookRow; sourceTable: string; sourceId: string; warnings: string[]
  productionUnits?: { id: string; name: string }[]
  fertilization?: NotebookFertilizationDetails
}

const sources = {
  treatment_register: 'id,application_context,phyto_job,planner_execution_id,production_unit_ids,production_unit_labels,production_unit_farm_id,production_unit_farm_name,production_unit_cuaa,registered_parcel_sqm,treatment_date,application_time,field_row_id,bed_row_id,zone_id,parcel_id,parcel_label,crop_name,eppo_code,bbch_stage,product_name,active_ingredient,product_lot_code,registration_number,target_pest,dosage,dosage_unit,area_treated,method,operator_id,operator_name,license_number,license_expiry,equipment_id,equipment_name,equipment_serial,pre_harvest_interval_days,mixing_instructions,mixture_liters,water_application_mode,water_volume_hl_per_ha,total_water_hl,register_warnings,inventory_used,inventory_unit,reason,notes,revision_no,voided_at,void_reason,created_at,area_identification_method,surface_type,use_type,structure_ref,structure_volume_m3,structure_surface_m2,seed_quantity,seed_quantity_unit,seed_lot_code',
  fertilizer_application_logs:'id,voided_at,application_date,field_row_id,bed_row_id,zone_id,crop_name,fertilizer_name,fertilizer_type,nitrogen_n,phosphorus_p,potassium_k,dosage,dosage_unit,area_applied,application_method,operator_name,notes,notebook_operation_id,notebook_details,requested_area:notebook_request->effectiveAreaSqm',
  watering_logs:'id,date,completed,field_row_id,bed_row_id,zone_id,liters_applied,duration_minutes,method',
  mechanical_work_register:'id,work_date,field_row_id,bed_row_id,zone_id,work_type,area_m2,equipment_type,duration_minutes',
  harvest_logs:'id,harvest_date,field_row_id,zone_id,plant_name,quantity,unit,variety',
  planting_batches:'id,field_row_id,plant_name,variety,sowing_date,transplanting_date,plants_count,seed_packet_id,seeds_used,seedling_batch_id',
  garden_tasks:'id,field_row_id,bed_row_id,zone_id,task_type,completed,actual_completed_date,date,plant_name,variety,seed_packet_id,seedling_batch_id',
  farm_parcels:'id,farm_id,name,pcg_reference,cadastral_municipality,belfiore_code,census_section,sheet,parcel,subparcel,area_ha,field_row_id,zone_id',
  field_rows:'id,zone_id',
}
type Source = keyof typeof sources
// The JSON snapshot is specific to fertilizer logs. Other tables contain scalar
// display fields and must not expose the snapshot type on unrelated properties.
type FertilizationSourceRow = NotebookRow | {
  id:string; notebook_operation_id:string; notebook_details:NotebookFertilizationDetails
  application_date:string; fertilizer_name:string; dosage:number; dosage_unit:string
}
export type NotebookData = Partial<Record<Exclude<Source,'fertilizer_application_logs'>, NotebookRow[]>> & {
  notebook_operation_records?: {
    id:string; operation:string; occurred_on:string; parcel_ids:string[]; operator_ids:string[]; equipment_ids:string[]
    details:Record<string,string|number|boolean>; notes:string
    recorded_context?:{id:string;name:string;farmId:string;farmName:string;cuaa:string;cycleId:string|null;crop:string|null;variety?:string|null}[]|null
  }[]
  fertilizer_application_logs?:FertilizationSourceRow[]
}
export const notebookSources = Object.keys(sources) as Source[]

// Queste due migrazioni sono additive. I campi di identità, storico e annullamento
// restano obbligatori anche sui database precedenti.
const annexColumns = ['area_identification_method','surface_type']
const useColumns = ['use_type','structure_ref','structure_volume_m3','structure_surface_m2','seed_quantity','seed_quantity_unit','seed_lot_code']
function earlierProjection(columns:string,error:{code:string;message:string}):string|undefined {
  if(error.code!=='42703') return
  const missing=/^column (?:treatment_register\.)?"?([a-z_]+)"? does not exist$/.exec(error.message)?.[1]
  if(!missing) return
  const omit=annexColumns.includes(missing)?[...annexColumns,...useColumns]:useColumns.includes(missing)?useColumns:[]
  if(!omit.length||!columns.split(',').includes(missing))return
  return columns.split(',').filter(k=>!omit.includes(k)).join(',')
}
class MissingNotebookSnapshot extends Error {}
export type NotebookMode = 'extended'|'standard'|'basic'

export async function notebookSnapshot(db:SupabaseClient, gardenId:string, ownerId:string|null, phyto=false):Promise<NotebookData> {
  const {data,error}=await db.rpc('notebook_snapshot',{p_garden:gardenId,p_owner:ownerId,p_phyto:phyto})
  if(error?.code==='PGRST202') throw new MissingNotebookSnapshot('Istantanea del Quaderno non installata')
  if(error || !data || !Array.isArray(data.treatment_register)) throw new Error('Istantanea del Quaderno non disponibile')
  return data as NotebookData
}

export async function readNotebookForDisplay(db:SupabaseClient,gardenId:string):Promise<{rows:NotebookData;mode:NotebookMode}> {
  let rows: NotebookData
  let mode:NotebookMode='extended'
  try {
    rows=await notebookSnapshot(db,gardenId,null)
  } catch(error) {
    if(!(error instanceof MissingNotebookSnapshot))throw error
    mode='standard'
    rows=await readTables(db,gardenId,undefined,false,undefined,()=>{mode='basic'})
  }
  if (!rows.notebook_operation_records) {
    try { rows.notebook_operation_records=await loadOperationRecords(db,gardenId) }
    catch (error) {
      // Older display-only installations may predate the operations table.
      if ((error as {code?:string}).code !== 'PGRST205') throw error
    }
  }
  return {rows,mode}
}

// La lettura per export e condivisioni mantiene la proiezione completa.
export async function loadNotebookData(db: SupabaseClient, gardenId: string, ownerId?:string, treatmentsOnly=false, sharedIds?:string[]):Promise<NotebookData> {
  return readTables(db,gardenId,ownerId,treatmentsOnly,sharedIds)
}

async function readTables(db: SupabaseClient, gardenId: string, ownerId?:string, treatmentsOnly=false, sharedIds?:string[], onBasic?:()=>void):Promise<NotebookData> {
  if(sharedIds && sharedIds.length>100) {
    const rows:NotebookRow[]=[]
    for(let i=0;i<sharedIds.length;i+=100){
      const page=await loadNotebookData(db,gardenId,ownerId,true,sharedIds.slice(i,i+100))
      rows.push(...(page.treatment_register??[]))
    }
    return {treatment_register:rows}
  }
  const result: NotebookData = {}
  await Promise.all(notebookSources.map(async table => {
    if (sharedIds && table !== 'treatment_register') return
    if (treatmentsOnly && !['treatment_register','farm_parcels'].includes(table)) return
    const rows: NotebookRow[] = []
    let columns=sources[table]
    for (;;) {
      let q = db.from(table).select(columns, {count:'exact'}).eq('garden_id',gardenId)
      if (sharedIds) q=q.in('id',sharedIds).is('voided_at',null)
      if (ownerId && table==='treatment_register') q=q.eq('user_id',ownerId)
      if (table==='garden_tasks') q=q.eq('completed',true).in('task_type',['Sowing','Transplant'])
      if (table==='watering_logs') q=q.eq('completed',true)
      const {data,error,count} = await q.order('id').range(rows.length,rows.length+499)
      if (error) {
        // A missing optional column should not hide the rest of the parcel or operation.
        const optional=table==='treatment_register' ? ['application_context','phyto_job','registered_parcel_sqm','mixing_instructions','production_unit_ids','production_unit_labels','production_unit_farm_id','production_unit_farm_name','production_unit_cuaa','water_application_mode','water_volume_hl_per_ha','total_water_hl'] : table==='fertilizer_application_logs' ? ['notebook_operation_id','notebook_details','voided_at'] : table==='farm_parcels' ? ['belfiore_code','census_section'] :
          table==='garden_tasks' || table==='planting_batches' ? ['seed_packet_id','seeds_used','seedling_batch_id'] : []
        if (table==='fertilizer_application_logs' && error.code==='42703' && error.message.includes('notebook_request') && columns.includes('requested_area:')) {
          columns=columns.split(',').filter(k=>!k.startsWith('requested_area:')).join(',')
          continue
        }
        if (error.code==='42703' && optional.length) {
          const missing=/^column (?:[a-z_]+\.)?"?([a-z_]+)"? does not exist$/.exec(error.message)?.[1]
          if(missing && optional.includes(missing) && columns.split(',').includes(missing)) {
            columns=columns.split(',').filter(k=>k!==missing).join(',')
            continue
          }
        }
        const earlier=onBasic && table==='treatment_register' && earlierProjection(columns,error)
        if(earlier){columns=earlier;onBasic?.();continue}
        if(table==='treatment_register')throw new Error('Impossibile leggere il registro dei trattamenti.')
        throw new Error('Impossibile leggere le attività del Quaderno.')
      }
      if (!data?.length) break
      rows.push(...data as unknown as NotebookRow[])
      if (count!==null && rows.length>=count) break
    }
    if (table==='fertilizer_application_logs') {
      for (const row of rows) {
        const area = recordedFertilizationArea(row)
        if (area != null) row.area_applied = area
        delete row.requested_area
      }
    }
    result[table]=table==='fertilizer_application_logs'?rows.filter(row=>!row.voided_at):rows
  }))
  return result
}

// A fertilizer operation may span several inventory movements. The first page may
// therefore contain fewer than three distinct operations.
async function recentFertilizations(db:SupabaseClient, garden:string) {
  const historical = 'id,application_date,fertilizer_name,crop_name'
  let columns = historical + ',notebook_operation_id,notebook_details'
  const heads = new Map<string,NotebookRow>()
  let offset = 0
  while (heads.size < 3) {
    const query = db.from('fertilizer_application_logs').select(columns).eq('garden_id',garden)
      .not('application_date','is',null).order('application_date',{ascending:false}).order('id',{ascending:false})
    const {data,error} = await (offset ? query.range(offset,offset+2) : query.limit(3))
    if (error) {
      if (columns !== historical && error.code === '42703' &&
          /^column (?:fertilizer_application_logs\.)?"?notebook_(?:operation_id|details)"? does not exist$/.test(error.message)) {
        columns = historical
        continue
      }
      throw error
    }
    const rows = (data ?? []) as unknown as NotebookRow[]
    for (const row of rows) {
      const key = String(row.notebook_operation_id || row.id)
      if (!heads.has(key) || key === row.id) heads.set(key,row)
    }
    if (rows.length < 3) break
    offset += rows.length
  }
  return [...heads.values()]
}

// Fetch both dates for batches and completed tasks. Their effective date depends on the event.
export async function recentOperations(db:SupabaseClient, garden:string) {
  const dates = [
    ['treatment_register','treatment_date'],['fertilizer_application_logs','application_date'],
    ['watering_logs','date'],['mechanical_work_register','work_date'],['harvest_logs','harvest_date'],
    ['planting_batches','sowing_date'],['planting_batches','transplanting_date'],
    ['garden_tasks','actual_completed_date'],['garden_tasks','date'],
  ] as const
  const pages=await Promise.all(dates.map(async ([table,date])=>{
    if (table==='fertilizer_application_logs') return {table,rows:await recentFertilizations(db,garden)}
    // Il riepilogo Oggi riporta titolo e data. Non richiede campi di dettaglio del registro.
    const columns=table==='treatment_register'?'id,treatment_date,product_name,crop_name,parcel_id,parcel_label,voided_at'
      :sources[table]
    let query=db.from(table).select(columns).eq('garden_id',garden).not(date,'is',null)
    if(table==='treatment_register') query=query.is('voided_at',null)
    if(table==='watering_logs'||table==='garden_tasks') query=query.eq('completed',true)
    if(table==='garden_tasks') {
      query=query.in('task_type',['Sowing','Transplant'])
      if(date==='date') query=query.is('actual_completed_date',null)
    }
    const {data,error}=await query.order(date,{ascending:false}).order('id',{ascending:false}).limit(3)
    if(error) throw error
    return {table,rows:data as unknown as NotebookRow[]}
  }))
  const data:NotebookData={}
  for(const {table,rows} of pages){
    const items=data[table]??=[]
    for(const row of rows) if(!items.some(item=>item.id===row.id)) items.push(row)
  }
  return buildEntries(data).slice(-3).reverse()
}

export function buildEntries(data: NotebookData, includeVoided = false): NotebookEntry[] {
  const rows: NotebookEntry[]=[]
  const parcels=data.farm_parcels??[]
  const parcelNames = new Map(parcels.map(p => [p.id, p.name]))
  const zones=new Map(data.field_rows?.map(row=>[row.id,row.zone_id]))
  const add=(sourceTable:Source, r:NotebookRow, kind:NotebookKind, day:unknown, title:unknown, fertilization?:NotebookFertilizationDetails)=>{
    if (!day || (!includeVoided && r.voided_at)) return
    const date=String(day).slice(0,10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return
    const saved=fertilization?.recordedContext
    const complete=saved && saved.length===fertilization?.productionUnits.length &&
      fertilization.productionUnits.every(u=>saved.some(h=>h.id===u.id))
    const common=complete && saved.every(h=>h.farmId===saved[0].farmId) ? saved[0] : null
    if(common?.farmId && common.farmName && common.cuaa) {
      // The generic audit trigger only knows zones and rows. For an explicit
      // unit selection use the server snapshot, never today's farm directory.
      const ctx={...contextOf(r),origin:'recorded',farm_id:common.farmId,farm:common.farmName,cuaa:common.cuaa}
      r={...r,book_context:ctx as unknown as NotebookRow[string]}
    }
    const zone=zones.get(r.field_row_id) || r.zone_id
    const ctx=contextOf(r)
    const parcel=kind==='Trattamento'||ctx.origin ? undefined :
      parcels.find(p=>p.field_row_id && p.field_row_id===r.field_row_id) ?? parcels.find(p=>p.zone_id && p.zone_id===zone)
    const warnings = evidenceChecks(r,kind,date)
    if (kind === 'Trattamento') {
      const warning = ctx.origin==='legacy' ? null : recordedWarning(r)
      const checks = [...missingTreatmentFields(r), ...missingQdcaFields(r),
        ...(Array.isArray(r.register_warnings) ? r.register_warnings : [])]
      if (warning) checks.push(warning)
      if (!r.voided_at && (r.use_type || 'superfici') === 'superfici') checks.push(...harvestReview(r,data))
      warnings.push(...new Set<string>(checks))
    }
    const unitIds = kind === 'Trattamento' && Array.isArray(r.production_unit_ids) ? r.production_unit_ids : []
    const names = Array.isArray(r.production_unit_labels) ? r.production_unit_labels : []
    const productionUnits = fertilization?.productionUnits ?? unitIds.map((id, i) => ({ id, name: String(names[i] || parcelNames.get(id) || id) }))
    const linked = kind==='Raccolta' && !r.field_row_id && !r.zone_id && !ctx.parcel_id && !r.book_recheck
      ? detailOf(r).harvestParcel : undefined
    const historicParcelId = String(r.parcel_id || ctx.parcel_id || linked || parcel?.id || '')
    const historicParcelName = String(r.parcel_label || ctx.parcel_label || (linked && (parcelNames.get(linked) || linked)) || parcel?.name || '')
    // Dosage and NPK on the source row refer only to its own product.
    const details = fertilization && fertilization.products.length > 1 ? {...r, dosage:null, dosage_unit:null,
      fertilizer_name:String(title), fertilizer_type:null, nitrogen_n:null, phosphorus_p:null, potassium_k:null} : r
    if (fertilization) {
      Object.assign(details,{
        production_unit_farm_id:common?.farmId??null,production_unit_farm_name:common?.farmName??null,
        production_unit_cuaa:common?.cuaa??null,recorded_cycles:complete?saved.flatMap(h=>h.cycleId?[h.cycleId]:[]):[],
        variety:complete?[...new Set(saved.map(h=>h.variety).filter(Boolean))].join(', ')||null:null,
      })
      if(!common?.farmName || !common.cuaa) warnings.push('Azienda e CUAA della concimazione da verificare')
      if(!complete || saved.some(h=>!h.cycleId)) warnings.push('Ciclo colturale da verificare')
    }
    if(fertilization?.bbchStage!=null) details.bbch_stage=fertilization.bbchStage
    rows.push({sourceTable,sourceId:String(fertilization ? r.notebook_operation_id : r.id),kind,date,title:String(title || kind),details,
      ...(fertilization ? {fertilization} : {}),
      crop:String(r.crop_name || r.plant_name || ''),
      parcelId:productionUnits.length ? (productionUnits.length === 1 ? productionUnits[0].id : '') : historicParcelId,
      parcel:productionUnits.length ? productionUnits.map(unit => unit.name).join(', ') : historicParcelName,
      ...(productionUnits.length ? { productionUnits } : {}), warnings})
  }
  for(const r of data.treatment_register??[]) add('treatment_register',r,'Trattamento',r.treatment_date,r.product_name)
  const fertilizerHeads = new Map<string,{row:NotebookRow; details:NotebookFertilizationDetails}>()
  for (const raw of data.fertilizer_application_logs ?? []) {
    const {notebook_details, ...row} = raw
    const key = row.notebook_operation_id
    if (typeof key !== 'string' || !isNotebookFertilizationDetails(notebook_details)) {
      add('fertilizer_application_logs',row,'Concimazione',row.application_date,row.fertilizer_name)
      continue
    }
    if (row.id === key || !fertilizerHeads.has(key)) fertilizerHeads.set(key,{row,details:notebook_details})
  }
  for (const {row,details} of fertilizerHeads.values()) {
    add('fertilizer_application_logs',row,'Concimazione',row.application_date,details.products.map(product=>product.name).join(', '),details)
  }
  for(const r of data.watering_logs??[]) if(r.completed) add('watering_logs',r,'Irrigazione',r.date,r.liters_applied+' L')
  for(const r of data.mechanical_work_register??[]) add('mechanical_work_register',r,'Lavorazione',r.work_date,r.work_type)
  for(const r of data.harvest_logs??[]) add('harvest_logs',r,'Raccolta',r.harvest_date,[r.quantity,r.unit].filter(Boolean).join(' '))
  for(const r of data.planting_batches??[]){
    add('planting_batches',r,'Semina',r.sowing_date,r.variety)
    add('planting_batches',r,'Trapianto',r.transplanting_date,r.variety)
  }
  for(const r of data.garden_tasks??[]){
    if (!r.completed || !['Sowing','Transplant'].includes(String(r.task_type))) continue
    const kind=r.task_type==='Sowing'?'Semina':'Trapianto'
    const day=String(r.actual_completed_date || r.date || '').slice(0,10)
    if(r.field_row_id && rows.some(e=>e.sourceTable==='planting_batches' && e.kind===kind && e.date===day &&
      e.details.field_row_id===r.field_row_id && e.crop===r.plant_name && (e.details.variety??'')===(r.variety??''))) continue
    add('garden_tasks',r,kind,day,r.variety)
  }
  return rows.sort((a,b)=>a.date.localeCompare(b.date)||a.sourceId.localeCompare(b.sourceId))
}

export function matchesNotebookParcel(entry: Pick<NotebookEntry, 'parcelId' | 'productionUnits'>, parcelId: string) {
  return entry.parcelId === parcelId || Boolean(entry.productionUnits?.some(unit => unit.id === parcelId))
}

export const campaignView=(rows:NotebookEntry[],year:number,parcelId='',period=campaignPeriod(year))=>rows.filter(r=>
  inCampaign(r.date,period) && (!parcelId || matchesNotebookParcel(r,parcelId)))

export function harvestWarnings(rows: NotebookEntry[],year:number,parcelId='',period=campaignPeriod(year)) {
  const treatments=rows.filter(r=>r.kind==='Trattamento' && !r.details.voided_at &&
    (!r.details.use_type || r.details.use_type==='superfici') && preHarvestDays(r.details.pre_harvest_interval_days)!==0)
  const located=(e:NotebookEntry)=>!!(e.parcelId || e.productionUnits?.length)
  const relevant=(e:NotebookEntry)=>!parcelId || !located(e) || matchesNotebookParcel(e,parcelId)
  return rows.filter(r=>r.kind==='Raccolta' && !r.details.voided_at && inCampaign(r.date,period))
    .flatMap(harvest=>treatments.flatMap(treatment=>{
      const days=(Date.parse(harvest.date)-Date.parse(treatment.date))/86400000
      const interval=preHarvestDays(treatment.details.pre_harvest_interval_days)
      if(!Number.isFinite(days) || days<0 || (interval!==null && days>=interval))return []
      // A missing reference is not proof of either exposure or a different location.
      const h=harvest.details, t=treatment.details
      if(h.garden_id && t.garden_id && h.garden_id!==t.garden_id)return []
      const sameRow=h.field_row_id && t.field_row_id ? h.field_row_id===t.field_row_id : null
      // Compare all recorded parcels before applying the view filter. An
      // intersection elsewhere must not turn into a conflict in this view.
      const shared=located(harvest) && located(treatment)
        ? (harvest.productionUnits?.length ? harvest.productionUnits : [{id:harvest.parcelId}])
            .some(unit=>matchesNotebookParcel(treatment,unit.id))
        : null
      const conflicting=shared===false && sameRow===true
      if(conflicting){
        if(parcelId && !relevant(harvest) && !relevant(treatment))return []
      }else{
        if(!relevant(harvest) || !relevant(treatment))return []
        if(shared===false)return []
        if(shared===null && (sameRow===false ||
          (sameRow===null && h.zone_id && t.zone_id && h.zone_id!==t.zone_id)))return []
      }
      const unlocated=conflicting || sameRow===false ||
        (shared===null && sameRow===null && !(h.zone_id && t.zone_id))
      return [{harvest,treatment,days,interval,unlocated,conflicting}]
    }))
}
