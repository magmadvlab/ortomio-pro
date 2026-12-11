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

type Phase = CadastralRotation['phases'][number]
export type RotationPhase = Phase & { municipality:string; sheet:string; number:string; section:string; subparcel:string }
export type SharedRotation = Omit<SavedCadastralRotations,'rotations'> & { id:string; phases:RotationPhase[]; legacy?:boolean; rotations?:CadastralRotation[] }

export function groupRotationPhases(phases:RotationPhase[], ignoreParts:boolean):CadastralRotation[] {
  const groups = new Map<string,CadastralRotation>()
  for (const phase of [...phases].sort((a,b)=>a.start.localeCompare(b.start)||a.id.localeCompare(b.id))) {
    const parts = [phase.municipality,phase.sheet,phase.number,...(ignoreParts?[]:[phase.section,phase.subparcel])]
    const key = JSON.stringify(parts)
    const group = groups.get(key) ?? {key,label:parts.join(' / '),phases:[]}
    if (!group.phases.some(item=>item.id===phase.id)) group.phases.push(phase)
    groups.set(key,group)
  }
  return [...groups.values()]
}

export function previewAssignedRotations(cycles:ProductionCycle[], parcels:import('./notebookCadastre').CadastralParcel[], ignoreParts:boolean) {
  const byId = new Map(cycles.map(c=>[c.id,c]))
  const phases:RotationPhase[] = []
  const links:{parcelId:string;cycleId:string}[] = []
  const normalized=(value:string)=>value.trim().toUpperCase().replace(/^0+(?=\d+$)/,'')
  for (const p of parcels) {
    for (const allocation of p.allocations) {
      const cycle=byId.get(allocation.cycleId)
      if (!cycle) continue
      links.push({parcelId:p.id,cycleId:cycle.id})
      phases.push({id:cycle.id,parcel:cycle.parcel,year:cycle.year,name:cycle.fields.name,crop:cycle.fields.crop,
        start:cycle.fields.start,end:cycle.fields.end,municipality:(p.belfiore||p.municipality).trim().toUpperCase(),
        sheet:normalized(p.sheet),number:normalized(p.number),subparcel:normalized(p.subparcel),section:p.section.trim().toUpperCase()})
    }
  }
  const assigned=new Set(links.map(link=>link.cycleId))
  return {rotations:groupRotationPhases(phases,ignoreParts),links,unmatched:cycles.filter(c=>!assigned.has(c.id)).map(c=>c.fields.name)}
}
