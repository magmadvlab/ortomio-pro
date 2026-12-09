import type { NotebookRow } from './campaignNotebookService'
import type { ProductionCycle } from './productionCycleRegister'

export type CadastralRotation = {
  key:string; label:string
  phases:{id:string; parcel:string; year:number; name:string; crop:string; start:string; end:string}[]
}

export function groupCadastralRotations(cycles:ProductionCycle[],parcels:NotebookRow[],ignoreParts:boolean) {
  const plots=new Map(parcels.map(plot=>[plot.id,plot]))
  const rotations=new Map<string,CadastralRotation>()
  const unmatched:string[]=[]
  const seen=new Set<string>()
  const normalized=(value:NotebookRow[string])=>typeof value==='string'||typeof value==='number'
    ?String(value).trim().toLocaleUpperCase('it'):''
  for(const cycle of [...cycles].sort((a,b)=>a.fields.start.localeCompare(b.fields.start)||a.id.localeCompare(b.id))){
    if(seen.has(cycle.id))continue
    seen.add(cycle.id)
    const plot=plots.get(cycle.parcel)
    const municipality=normalized(plot?.belfiore_code)||normalized(plot?.cadastral_municipality)
    const sheet=normalized(plot?.sheet), parcel=normalized(plot?.parcel)
    if(!municipality||!sheet||!parcel){unmatched.push(cycle.fields.name);continue}
    const parts=[municipality,sheet,parcel]
    if(!ignoreParts)parts.push(normalized(plot?.census_section),normalized(plot?.subparcel))
    const key=JSON.stringify(parts)
    const rotation=rotations.get(key)??{key,label:parts.join(' / '),phases:[]}
    rotation.phases.push({id:cycle.id,parcel:cycle.parcel,year:cycle.year,name:cycle.fields.name,crop:cycle.fields.crop,
      start:cycle.fields.start,end:cycle.fields.end})
    rotations.set(key,rotation)
  }
  return {rotations:[...rotations.values()],unmatched}
}

export type SavedCadastralRotations = {year:string;parcel:string;ignoreParts:boolean;filters:Record<string,string>;rotations:CadastralRotation[]}

export function saveRotationSelection(previous:SavedCadastralRotations[], next:SavedCadastralRotations) {
  const same=(selection:SavedCadastralRotations)=>selection.year===next.year&&selection.parcel===next.parcel&&selection.ignoreParts===next.ignoreParts
  return [...previous.filter(selection=>!same(selection)),next]
}
