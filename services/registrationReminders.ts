import {campaignPeriod,inCampaign} from './notebookCampaign'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { NotebookData, NotebookRow } from './campaignNotebookService'
import { orderedUnitIds } from './treatmentProductionUnits'
import { detailOf } from './notebookChecks'
import { calendarDate, recordedDelay, registrationDeadline, registrationStatus } from './qdcaCompliance'

export type ExecutionPlan = {
  id:string
  garden_id:string
  product_type:string
  product_name:string
  actual_application_date?:string|null
  status:string
  field_row_id?:string|null
  zone_id?:string|null
  production_unit_ids?:string[]|null
}

export type RegistrationReminder = {
  id:string
  product:string
  date:string
  deadline:string
  parcelId:string
  parcelIds:string[]
  status:'verify'|'due_soon'|'late'|'pending'
  message:string
}

export async function loadExecutionPlans(db:SupabaseClient, garden:string) {
  const plans:ExecutionPlan[]=[]
  const legacyColumns='id,garden_id,product_name,product_type,status,actual_application_date,field_row_id,zone_id'
  let withUnits=true
  for (;;) {
    const {data,error,count}=await db.from('nutrition_treatments')
      .select<string,ExecutionPlan>(withUnits ? `${legacyColumns},production_unit_ids` : legacyColumns,{count:'exact'})
      .eq('garden_id',garden).eq('product_type','treatment')
      .in('status',['completed','in_progress']).not('actual_application_date','is',null)
      .order('id').range(plans.length,plans.length+499)
    if(withUnits && error && ['42703', 'PGRST204'].includes(error.code) && error.message?.includes('production_unit_ids')) {
      withUnits=false
      continue
    }
    if(error) throw new Error('Piani dei trattamenti non disponibili')
    if(!data?.length) break
    plans.push(...data)
    if(count!=null && plans.length>=count) break
  }
  return plans
}

// Include anche gli annullati. Un annullamento esplicito non riapre un promemoria.
export async function loadPlannerLinks(db:SupabaseClient, garden:string, ids:string[]) {
  const links:NotebookRow[]=[]
  for(let i=0;i<ids.length;i+=100) {
    const {data,error}=await db.from('treatment_register')
      .select('planner_execution_id,voided_at,treatment_date,created_at,product_name,reason,notes,active_ingredient,registration_number,product_lot_code,target_pest,operator_name,production_unit_labels,register_warnings,dosage_unit,mixture_liters')
      .eq('garden_id',garden).in('planner_execution_id',ids.slice(i,i+100))
    if(error) throw new Error('Collegamenti al registro non disponibili')
    links.push(...(data??[]))
  }
  return links
}

const display = (date:string) => date.split('-').reverse().join('/')

export function registrationReminders(plans:ExecutionPlan[], data:NotebookData, garden:string, now:string, immediate=false) {
  const seen=new Set((data.treatment_register??[]).map(row=>row.planner_execution_id))
  const parcels=data.farm_parcels??[]
  const zones=new Map(data.field_rows?.map(row=>[row.id,row.zone_id]))
  const parcelByRow=new Map<NotebookRow[string],string>()
  const parcelByZone=new Map<NotebookRow[string],string>()
  for(const parcel of parcels) {
    if(parcel.field_row_id) parcelByRow.set(parcel.field_row_id,String(parcel.id))
    if(parcel.zone_id) parcelByZone.set(parcel.zone_id,String(parcel.id))
  }
  const parcelFor = (row:NotebookRow[string], zone:NotebookRow[string]) =>
    parcelByRow.get(row) ?? parcelByZone.get(zones.get(row) || zone)
  const today=calendarDate(now)
  const harvests=[...(data.garden_tasks??[]).filter(r=>r.task_type==='Harvest'&&!r.completed),...(data.harvest_logs??[])]
  const alerts:RegistrationReminder[]=[]
  for(const plan of plans) {
    if(!plan.id || seen.has(plan.id) || plan.garden_id!==garden || plan.product_type!=='treatment' ||
      !['completed','in_progress'].includes(plan.status) || !plan.actual_application_date) continue
    const date=calendarDate(plan.actual_application_date)
    if(!date || date>today) continue
    const {status}=registrationStatus({treatmentDate:date,now:today})
    const explicitUnits=orderedUnitIds(plan.production_unit_ids ?? [])
    const legacyParcel=explicitUnits.length ? undefined : parcelFor(plan.field_row_id,plan.zone_id)
    const parcelIds=explicitUnits.length ? explicitUnits : legacyParcel ? [legacyParcel] : []
    const recordedHarvests=(data.notebook_operation_records??[])
      .filter(r=>r.operation==='Raccolte' && r.parcel_ids.some(id=>parcelIds.includes(id)))
      .map(r=>r.occurred_on)
    const harvest=harvests.filter(r=>explicitUnits.length
        ? explicitUnits.includes(parcelFor(r.field_row_id,r.zone_id) ?? '')
        : plan.field_row_id ? r.field_row_id===plan.field_row_id : !!plan.zone_id && r.zone_id===plan.zone_id)
      .map(r=>calendarDate(String(r.harvest_date??r.date??''))).concat(recordedHarvests).filter(d=>d>=date).sort()[0]
    if(status!=='due_soon' && status!=='late' && !immediate && !harvest) continue
    const deadline=registrationDeadline(date)
    if(!deadline) continue
    seen.add(plan.id)
    // Avvia salva la data di inizio. Solo il completamento conferma l'esecuzione.
    const verify=plan.status==='in_progress'
    const message=verify ? 'Verifica l’esecuzione. Se il lavoro è finito, conferma il trattamento.'
      : status==='late' ? 'Soglia di registrazione superata il '+display(deadline)
      : harvest && harvest<=deadline ? 'Possibile raccolta nella stessa area il '+display(harvest)+'. Verifica subito coltura e annotazione.'
      : status==='due_soon' ? 'Da registrare entro il '+display(deadline)
      : 'Controlla ora la registrazione e la data di raccolta.'
    alerts.push({id:plan.id,product:plan.product_name,date,deadline,parcelIds,parcelId:parcelIds.length === 1 ? parcelIds[0] : '',
      status:verify?'verify':status==='late'?'late':status==='due_soon'?'due_soon':'pending',message})
  }
  return alerts.sort((a,b)=>a.deadline.localeCompare(b.deadline)||a.id.localeCompare(b.id))
}

export function remindersForCampaign(alerts:RegistrationReminder[],year:number,parcelId:string,period=campaignPeriod(year)) {
  return alerts.filter(a=>(inCampaign(a.date,period) || inCampaign(a.deadline,period)) &&
    (!parcelId || a.parcelIds.includes(parcelId)))
}

export function recordedWarning(row:NotebookRow) {
  const detail=detailOf(row)
  if(['carta','ignoto'].includes(detail.medium)||detail.firstNote) return null
  const delay=recordedDelay(String(row.treatment_date??''),row.created_at)
  if(!delay) return 'Data di registrazione da verificare'
  if(delay.status!=='late') return null
  const deadline=registrationDeadline(String(row.treatment_date))
  return 'Registrato in ritardo dopo '+delay.days+' giorni'+(deadline?' (soglia indicativa del '+display(deadline)+')':'')
}

// Compare actual harvests, never a forecast, with the original annotation.
// A parcel match alone is an invitation to verify, not proof of infringement.
export function harvestReview(row:NotebookRow,data:NotebookData) {
  const day=calendarDate(String(row.treatment_date??''))
  const detail=detailOf(row)
  const first=calendarDate(detail.firstNote || (['carta','ignoto'].includes(detail.medium) ? '' : String(row.created_at??'')))
  if(!day || (first && first===day)) return []
  const plots=new Set(Array.isArray(row.production_unit_ids)?row.production_unit_ids:[])
  if(row.parcel_id) plots.add(String(row.parcel_id))
  const crop=String(row.crop_name||'').trim().toLowerCase()
  const dates=new Set<string>()
  const record=(value:unknown)=>{
    const date=calendarDate(String(value??''))
    const deadline=registrationDeadline(day)
    if(date && date>=day && (date<=day.slice(0,4)+'-12-31' || deadline && date<=deadline)) dates.add(date)
  }
  for(const op of data.notebook_operation_records??[]){
    if(op.operation!=='Raccolte'||!op.parcel_ids.some(id=>plots.has(id))) continue
    const relevant=op.recorded_context?.filter(c=>plots.has(c.id))
    if(crop && relevant?.length && relevant.every(c=>c.crop && c.crop.trim().toLowerCase()!==crop)) continue
    record(op.occurred_on)
  }
  for(const harvest of data.harvest_logs??[]){
    if(crop && harvest.plant_name && String(harvest.plant_name).trim().toLowerCase()!==crop)continue
    const linked=data.farm_parcels?.some(p=>plots.has(String(p.id)) &&
      (p.field_row_id && p.field_row_id===harvest.field_row_id || p.zone_id && p.zone_id===harvest.zone_id))
    if(linked || row.field_row_id && row.field_row_id===harvest.field_row_id || row.zone_id && row.zone_id===harvest.zone_id)
      record(harvest.harvest_date)
  }
  const ordered=[...dates].sort()
  if(!ordered.length) return ['Raccolta da verificare per la prima annotazione']
  if(first && first<=ordered[0]) return []
  return ['Verifica la prima annotazione'+(first?' del '+display(first):' mancante')+
    ' rispetto alle raccolte della stessa area del '+ordered.map(display).join(', ')]
}

export function retentionReview(year:number,today:string) {
  const through=String(year+3)+'-12-31'
  return {through,review:today>through}
}
