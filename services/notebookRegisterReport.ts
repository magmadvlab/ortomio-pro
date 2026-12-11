import type {SupabaseClient} from '@supabase/supabase-js'
import {z} from 'zod'

export const registerSections=z.array(z.object({title:z.string(),rows:z.array(z.array(z.string()).length(4))}))
export const registerSources=['notebook_cadastral_parcels','notebook_cadastral_assignments','notebook_cadastral_rotations',
  'notebook_cadastral_rotation_cycles','notebook_legacy_rotations','notebook_production_cycles','notebook_fertilization_areas',
  'notebook_fertilization_area_cycles','nutrition_schedules']

export async function readRegisterReport(db:SupabaseClient,garden:string,from:string|null,to:string|null){
  const {data,error}=await db.rpc('notebook_register_report',{p_garden:garden,p_from:from,p_to:to})
  if(error)throw Error('Prospetto dei registri condivisi non disponibile.')
  return registerSections.parse(data)
}
