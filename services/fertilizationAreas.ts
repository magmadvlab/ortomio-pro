import { z } from 'zod'
import type { ProductionCycle } from './productionCycleRegister'

const commonSchema=z.object({
  effectiveOn:z.iso.date().optional(),
  maximumWater:z.number().positive().max(100000000).optional(),
  waterPeriod:z.enum(['intervento','campagna']).optional(),
  id:z.string().min(1),name:z.string().trim().min(1).max(160),planId:z.string().min(1),
  unitIds:z.array(z.string().min(1)).min(1),soil:z.string().trim().max(500),
  irrigation:z.string().trim().min(1).max(200),
})
export type AreaKind='fertilization'|'irrigation'
export type FertilizationArea=z.infer<typeof commonSchema>
const schemaFor=(kind:AreaKind)=>commonSchema.refine(row=>kind==='fertilization'
  ? !!row.soil : row.maximumWater!==undefined&&row.waterPeriod!==undefined)


export function readFertilizationAreas(raw:string|null,kind:AreaKind='fertilization'){
  return z.array(schemaFor(kind)).parse(JSON.parse(raw??'[]'))
}

export function validateFertilizationArea(input:FertilizationArea,existing:FertilizationArea[],units:ProductionCycle[],plans:{id:string}[],kind:AreaKind='fertilization',campaign?:number){
  const result=schemaFor(kind).safeParse(input)
  if(!result.success)throw Error(kind==='irrigation'
    ? 'Compila nome, impianto, apporto massimo positivo, periodo, unità e programma.'
    : 'Compila nome, riferimento al suolo, impianto irriguo, unità e piano.')
  const area=result.data
  if(kind==='irrigation'&&campaign!==undefined&&(!area.effectiveOn||!area.effectiveOn.startsWith(campaign+'-')))
    throw Error('Indica una data di riferimento della campagna selezionata.')
  if(!plans.some(plan=>plan.id===area.planId))throw Error('Seleziona un piano disponibile per la campagna.')
  if(existing.some(row=>row.id!==area.id&&row.name.toLocaleLowerCase('it')===area.name.toLocaleLowerCase('it')))
    throw Error('Esiste già un’area con questo nome.')
  const selected=new Set(area.unitIds)
  const matching=units.filter(unit=>selected.has(unit.id))
  if(matching.length!==selected.size)throw Error('Una delle unità produttive selezionate non è disponibile.')
  if(new Set(matching.map(unit=>unit.fields.crop.trim().toLocaleLowerCase('it'))).size!==1)
    throw Error('Scegli unità produttive della stessa coltura. Le varietà possono essere diverse.')
  return {...area,unitIds:[...selected]}
}
