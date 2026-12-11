import type {SupabaseClient} from '@supabase/supabase-js'
import {planPages} from './cultivationPlan'

export type FarmNote = {id:string;legal_name:string;ddt_default_note:string}

export async function readFarmNotes(db:SupabaseClient, garden:string):Promise<FarmNote[]> {
  const parcels=await planPages(offset=>db.from('farm_parcels').select('farm_id').eq('garden_id',garden)
    .order('id').range(offset,offset+99))
  const ids=[...new Set(parcels.map(parcel=>String(parcel.farm_id)))]
  const notes:FarmNote[]=[]
  for(let i=0;i<ids.length;i+=100){
    const {data,error}=await db.from('farm_profiles').select('id,legal_name,ddt_default_note').in('id',ids.slice(i,i+100))
    if(error)throw error
    notes.push(...(data??[]))
  }
  return notes.sort((a,b)=>a.legal_name.localeCompare(b.legal_name))
}
