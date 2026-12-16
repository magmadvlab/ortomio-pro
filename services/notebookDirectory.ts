import type { SupabaseClient } from '@supabase/supabase-js'
import type { NotebookEntry } from './campaignNotebookService'
import { operationMenu, entryKey, notebookHref } from './workspaceNavigation'

export const directorySections = {
  farm_profiles: 'Anagrafica azienda', farm_estates: 'Isole aziendali / Poderi / Lotti', farm_parcels: 'Unità produttive e appezzamenti',
  farm_operators: 'Operatori', contractors: 'Contoterzisti', farm_equipment: 'Macchine e attrezzi',
  certified_suppliers: 'Fornitori',
} as const
export type DirectorySection = keyof typeof directorySections
export const estateKinds = {isola_aziendale:'Isola aziendale',podere:'Podere',lotto:'Lotto'} as const
export type DirectoryRow = {
  id:string; name:string; kind?:keyof typeof estateKinds; farm_id?:string; estate_id?:string; cuaa?:string; area_ha?:number
  license_number?:string; license_expiry?:string; type?:string; plate_or_serial?:string
  last_calibration_date?:string; status?:string; is_contractor?:boolean
}
export type DocumentTarget = {target_table:string;target_id:string;event_kind:string;label:string}
export const directoryTab = 'Anagrafiche e documenti'
export function isDirectorySection(key:string):key is DirectorySection {
  return Object.hasOwn(directorySections,key)
}
export async function directoryRows(db:SupabaseClient, garden:string, section:DirectorySection) {
  const table=section==='contractors'?'certified_suppliers':section
  const rows:DirectoryRow[]=[]
  for (;;) {
    let query=db.from(table).select(section==='farm_profiles'?'id,name:legal_name,cuaa':'*')
    if (['certified_suppliers','farm_estates','farm_parcels'].includes(table)) query=query.eq('garden_id',garden)
    if (section==='contractors') query=query.eq('is_contractor',true)
    const {data,error}=await query.order(section==='farm_profiles'?'legal_name':'name').order('id').range(rows.length,rows.length+99)
    if(error)throw error
    rows.push(...(data as unknown as DirectoryRow[]))
    if(data.length<100)return rows
  }
}
export function recordTarget(section:DirectorySection,row:DirectoryRow):DocumentTarget {
  return {target_table:section==='contractors'?'certified_suppliers':section,target_id:row.id,event_kind:'',label:row.name}
}
export function operationTarget(entry:NotebookEntry):DocumentTarget {
  return {target_table:entry.sourceTable,target_id:entry.sourceId,event_kind:entry.kind,label:[entry.date,entry.kind,entry.title].join(' · ').slice(0,500)}
}
export function inspectionTarget(item:{id:string;date:string;parcel:string;finding:string}):DocumentTarget{
  return {target_table:'notebook_monitoring_register',target_id:item.id,event_kind:'Ispezione',
    label:[item.date,'Ispezione',item.parcel,item.finding,item.id].filter(Boolean).join(' · ').slice(0,500)}
}
export function activityTarget(row:{id:string;occurred_on:string;operation:string}):DocumentTarget{
  return {target_table:'notebook_operation_records',target_id:row.id,event_kind:'Operazione',
    label:[row.occurred_on,row.operation,row.id].join(' · ')}
}
export function targetHref(garden:string,year:number,target:DocumentTarget,entries:NotebookEntry[]) {
  if(target.target_table==='notebook_monitoring_register')
    return notebookHref({garden,year,tab:'Monitoraggi',detail:'ispezioni'})+'#inspection-'+target.target_id
  if(target.target_table==='notebook_operation_records'){
    const tab=operationMenu.find(item=>item.tab===target.label.split(' · ')[1])?.tab
    return notebookHref({garden,year,tab:tab??'Operazioni',detail:'operation:'+target.target_id})
  }
  if(target.event_kind){
    const entry=entries.find(e=>e.sourceId===target.target_id&&e.sourceTable===target.target_table&&e.kind===target.event_kind)
    if(!entry)return null
    return notebookHref({garden,year:Number(entry.date.slice(0,4)),tab:entry.details.voided_at?'Trattamenti':'Operazioni',detail:entryKey(entry)})
  }
  return notebookHref({garden,year,tab:directoryTab,detail:target.target_table+':'+target.target_id})
}
