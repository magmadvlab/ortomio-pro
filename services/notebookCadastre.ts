import { z } from 'zod'
import type { ProductionCycle } from './productionCycleRegister'

const allocation = z.object({cycleId:z.string().min(1),area:z.number().positive()})
const parcel = z.object({
  id:z.string().min(1), municipality:z.string().trim().min(1).max(100),
  belfiore:z.string().trim().regex(/^(?:[A-Z][0-9]{3})?$/),
  section:z.string().trim().max(12), sheet:z.string().trim().min(1).max(20),
  number:z.string().trim().min(1).max(20), subparcel:z.string().trim().max(20),
  area:z.number().positive().max(99999999), allocations:z.array(allocation),
})
export type CadastralParcel = z.infer<typeof parcel>

export function readCadastre(raw:string|null):CadastralParcel[] {
  return z.array(parcel).parse(JSON.parse(raw??'[]'))
}

export function cadastralIdentity(row:Pick<CadastralParcel,'municipality'|'section'|'sheet'|'number'|'subparcel'>) {
  return JSON.stringify([row.municipality,row.section,row.sheet,row.number,row.subparcel].map(value=>{
    const normalized=value.trim().toLocaleUpperCase('it')
    return normalized.replace(/^0+(?=\d+$)/,'')
  }))
}

export function validateCadastralParcel(input:CadastralParcel, existing:CadastralParcel[], cycles:ProductionCycle[]) {
  const validated=parcel.safeParse(input)
  if(!validated.success)throw Error('Verifica i riferimenti catastali e le superfici.')
  const row=validated.data
  if(existing.some(other=>other.id!==row.id&&(cadastralIdentity(other)===cadastralIdentity(row)||
    (row.belfiore&&row.belfiore===other.belfiore&&cadastralIdentity({...other,municipality:row.municipality})===cadastralIdentity(row)))))
    throw Error('Questa particella catastale è già presente.')
  const ids=new Set<string>()
  for(const entry of row.allocations){
    const cycle=cycles.find(item=>item.id===entry.cycleId)
    if(!cycle||ids.has(entry.cycleId)||entry.area>row.area) throw Error('Verifica l’unità produttiva e la superficie assegnata.')
    ids.add(entry.cycleId)
    const elsewhere=existing.filter(other=>other.id!==row.id)
      .flatMap(other=>other.allocations).filter(item=>item.cycleId===entry.cycleId).reduce((sum,item)=>sum+item.area,0)
    if(elsewhere+entry.area-cycle.area>1e-8)throw Error('La superficie assegnata supera la superficie coltivata dell’unità produttiva.')
  }
  // Successioni sulla stessa particella possono riusare la stessa superficie in periodi distinti.
  for(const entry of row.allocations){
    const start=cycles.find(item=>item.id===entry.cycleId)!.fields.start
    const overlapping=row.allocations.filter(item=>{
      const cycle=cycles.find(candidate=>candidate.id===item.cycleId)!
      return cycle.fields.start<=start&&cycle.fields.end>=start
    })
    if(overlapping.reduce((sum,item)=>sum+item.area,0)-row.area>1e-8)
      throw Error('Le assegnazioni contemporanee superano la superficie catastale.')
  }
  return row
}
