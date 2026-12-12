import { totalApplied } from './notebookChecks'

export function productAmount(dose:number, unit:string, area?:number|null, mixture?:number|null) {
  if (['kg','g','L','ml'].includes(unit) && Number.isFinite(dose) && dose>0) return {value:dose,unit}
  return totalApplied({dosage:dose,dosage_unit:unit,area_applied:area??null,mixture_liters:mixture??null})
}

// Round cumulative boundaries, not independent shares. Stable ordering makes retries deterministic.
export function allocateTotal(total:number, input:{plantId:string; weight:number}[]) {
  const ticks=Math.round(total*1000)
  if (!Number.isSafeInteger(ticks) || ticks<=0 || Math.abs(total*1000-ticks)>1e-6)
    throw Error('Quantità non rappresentabile al millesimo. Ripartizione sospesa.')
  const sorted=[...input].sort((a,b)=>a.plantId.localeCompare(b.plantId))
  if (!sorted.length || sorted.some(p=>!Number.isFinite(p.weight)||p.weight<=0) ||
      new Set(sorted.map(p=>p.plantId)).size!==sorted.length)
    throw Error('Destinatari o pesi incompleti. Ripartizione sospesa.')
  const sum=sorted.reduce((n,p)=>n+p.weight,0)
  let cumulative=0, previous=0
  return sorted.map(({plantId,weight})=>{
    cumulative+=weight
    const boundary=Math.round(ticks*(cumulative/sum))
    const quantity=(boundary-previous)/1000
    previous=boundary
    if(quantity<=0) throw Error('Quota inferiore alla precisione disponibile.')
    return {plantId,quantity}
  })
}
