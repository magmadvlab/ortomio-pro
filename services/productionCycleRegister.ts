import { eppoCandidates } from '../data/eppoCrops'

export type ProductionCycle = {
  revision?:number; id:string; parcel:string; year:number; area:number
  fields:Record<string,string>; flags:string[]
  protocolChanges?:{date:string;description:string}[]
}

export function productionCycleKey(user:string,garden:string) {
  return 'ortomio:qdc:cycles:v1:'+JSON.stringify([user,garden])
}

export function readProductionCycles(raw:string|null):ProductionCycle[] {
  const rows: unknown = JSON.parse(raw??'[]')
  if(!Array.isArray(rows)||rows.some(row=>!row||typeof row.id!=='string'||typeof row.parcel!=='string'||
    typeof row.fields?.start!=='string'||typeof row.fields?.end!=='string'||!Array.isArray(row.flags))) {
    throw Error('Il registro locale delle unità produttive non è leggibile.')
  }
  return rows
}

export function cyclesForDate(cycles:ProductionCycle[],parcel:string,date:string) {
  return cycles.filter(cycle=>cycle.parcel===parcel && cycle.fields.start<=date && cycle.fields.end>=date)
}

export function requireCycleCoverage(cycles:ProductionCycle[],parcels:string[],date:string,eppoCode?:string|null) {
  for(const parcel of new Set(parcels)){
    const configured=cycles.filter(cycle=>cycle.parcel===parcel)
    const active=cyclesForDate(configured,parcel,date)
    if(configured.length&&!active.length) {
      throw Error('La data '+date+' è fuori dal periodo dei cicli registrati per almeno un appezzamento selezionato.')
    }
    if (eppoCode && active.length) {
      // A legacy cycle can lack a crop or use a custom name. It cannot
      // establish a mismatch with the explicit code entered in the register.
      const codes = active.flatMap(cycle=>eppoCandidates(cycle.fields.crop ?? ''))
      if (codes.length && !codes.includes(eppoCode)) {
        throw Error('Verifica la coltura EPPO. Nel piano per la data scelta risulta ' +
          active.map(cycle=>cycle.fields.crop).join(' / ') + '. Controlla ogni appezzamento selezionato.')
      }
    }
  }
}

export function deliverySites(cycles:ProductionCycle[],saved:string[]) {
  const names=new Map<string,string>()
  for(const name of [...saved,...cycles.map(cycle=>cycle.fields.destination)]){
    if(name?.trim()) names.set(name.trim().toLocaleLowerCase('it'),name.trim())
  }
  return [...names.values()].sort((a,b)=>a.localeCompare(b,'it'))
}
