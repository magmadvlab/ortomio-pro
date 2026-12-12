import type { Garden } from '@/types'
import type { FieldAlert, AlertCategory } from '@/types/fieldAlerts'

export const checks:Record<AlertCategory,string> = {
  water:'Irrigazione', treatment:'Trattamenti', heat:'Caldo', disease:'Rischio malattie', harvest:'Raccolta'
}
const rank={critical:0,warning:1,unknown:2,ok:3}
export function fieldOverview(gardens:Garden[], alerts:FieldAlert[], now:number) {
  return gardens.map(garden=>{
    const latest=new Map<AlertCategory,FieldAlert>()
    for(const a of alerts){
      if(a.gardenId!==garden.id || !Object.hasOwn(checks,a.category) ||
        !Object.hasOwn(rank,a.severity) || !(Date.parse(a.expiresAt)>now) || !Number.isFinite(Date.parse(a.computedAt))) continue
      const prior=latest.get(a.category)
      if(!prior || Date.parse(a.computedAt)>Date.parse(prior.computedAt) ||
        (a.computedAt===prior.computedAt && rank[a.severity]<rank[prior.severity])) latest.set(a.category,a)
    }
    const items=[...latest.values()].sort((a,b)=>rank[a.severity]-rank[b.severity])
    const issues=items.filter(a=>a.severity!=='ok')
    const missing=(Object.keys(checks) as AlertCategory[]).filter(key=>!latest.has(key))
    const status:keyof typeof rank=issues.length ? issues[0].severity : missing.length?'unknown':'ok'
    return {garden,items,issues,missing,status}
  }).sort((a,b)=>rank[a.status]-rank[b.status] || a.garden.name.localeCompare(b.garden.name,'it'))
}
export type OverviewRow=ReturnType<typeof fieldOverview>[number]
