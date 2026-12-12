import type { PlantOperation } from '../types/individualPlant'

type Origin = {parentOperationId?:string;parentOperationTable?:string}
export function unmatchedRowEvents<T extends Origin>(individual:Origin[],rows:T[]) {
  const keys=new Set(individual.filter(o=>o.parentOperationId).map(o=>o.parentOperationTable+':'+o.parentOperationId))
  return rows.filter(o=>!o.parentOperationId || !keys.has(o.parentOperationTable+':'+o.parentOperationId))
}

export type BalanceEntry=Pick<PlantOperation,'id'|'operationType'> & Partial<PlantOperation>
export function plantBalance(entries:BalanceEntry[],from='',to='') {
  const nutrients={appliedNitrogenKg:0,appliedPhosphorusKg:0,appliedPotassiumKg:0}
  const incomplete=new Set<string>()
  let fertilizers=0
  const groups=new Map<string,{label:string;product:string;unit:string;origin:string;amount:number}>()
  let missing=0,work=0
  const seen=new Set<string>()
  for(const entry of entries){
    const date=(entry.operationDate||entry.date||'').slice(0,10)
    if(entry.isFieldRowOperation || (from&&date<from) || (to&&(!date||date>to)) || seen.has(entry.id)) continue
    seen.add(entry.id)
    const type=entry.operationType
    if(['work','pruning','thinning','staking','mulching'].includes(type)){work++;continue}
    if(type!=='watering'&&type!=='fertilizing'&&type!=='treatment')continue
    if(type==='fertilizing'){
      fertilizers++
      const masses=entry.operationContext?.allocation?.nutrients
      for(const field of Object.keys(nutrients) as (keyof typeof nutrients)[]){
        const mass=masses?.[field]
        if(mass==null || !Number.isFinite(mass)) incomplete.add(field)
        else nutrients[field]+=mass
      }
    }
    const unit=entry.unit?.trim()
    const product=type==='watering'?'':entry.productName?.trim()
    if(!unit||!['kg','g','L','ml'].includes(unit)||!Number.isFinite(entry.quantity)||Number(entry.quantity)<=0||
      (type==='watering'&&!['L','ml'].includes(unit))||(type!=='watering'&&!product)){missing++;continue}
    const label={watering:'Acqua',fertilizing:'Concime',treatment:'Trattamento'}[type]
    const origin=entry.sourceType==='orchestrator_sync'?'Stima':entry.parentOperationId?'Collegata':'Registrata'
    const key=JSON.stringify([label,product,unit,origin])
    const group=groups.get(key)??{label,product:product??'',unit,origin,amount:0}
    group.amount+=Number(entry.quantity)
    groups.set(key,group)
  }
  const npk=Object.entries(nutrients).map(([field,mass],i)=>({
    name:['N','P','K'][i],kg:incomplete.has(field)?null:mass
  }))
  return {groups:[...groups.values()],work,missing,npk:fertilizers?npk:[]}
}
