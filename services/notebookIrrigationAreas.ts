import type { SupabaseClient } from '@supabase/supabase-js'
import type { FertilizationArea } from './fertilizationAreas'
import type { ProductionCycle } from './productionCycleRegister'

type IrrigationAreaRow = {
  id:string; revision?:number; effective_on:string; recorded_at:string; schedule_id:string|null; schedule_name:string
  name:string; irrigation_method:string; maximum_water:number; water_period:'intervento'|'campagna'
  units:{id:string;parcel:string;year:number;name:string;crop:string}[]
}

export function asIrrigationArea(row:IrrigationAreaRow) {
  return {
    id:row.id,revision:row.revision??1,name:row.name,soil:'',irrigation:row.irrigation_method,planId:row.schedule_id??'',
    maximumWater:Number(row.maximum_water),waterPeriod:row.water_period,effectiveOn:row.effective_on,
    unitIds:row.units.map(unit=>unit.id),units:row.units,scheduleName:row.schedule_name,recordedAt:row.recorded_at,
  }
}

export async function saveIrrigationArea(db:Pick<SupabaseClient,'rpc'>,garden:string,campaign:number,area:FertilizationArea,cycles:ProductionCycle[],revision=0) {
  const {data,error}=await db.rpc('save_notebook_irrigation_area',{p_garden:garden,p_campaign:campaign,p_area:area,
    p_revision:revision,p_cycles:cycles.filter(cycle=>area.unitIds.includes(cycle.id))})
  if(error)throw Error(error.code==='PGRST202'
    ? 'Il registro condiviso richiede la migrazione delle aree irrigue.'
    : 'Area irrigua non confermata dal database. Verifica programma, unità e collegamenti.')
  if(data!==area.id)throw Error('Conferma di salvataggio non verificabile. Riprova con la stessa scheda.')
}
