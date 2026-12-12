import type { OverviewRow } from './fieldOverview'

export type FieldFilter='all'|'active'|'unknown'|'ok'
export function matchesFilter(row:OverviewRow,key:FieldFilter){
  return key==='all' || (key==='active'?row.issues.length>0:key==='unknown'?row.missing.length>0:row.status===key)
}
export function FieldFilters({rows,value,onChange}:{rows:OverviewRow[];value:FieldFilter;onChange:(key:FieldFilter)=>void}){
  return <div role="group" aria-label="Filtra terreni" className="flex flex-wrap gap-2">
    {([['all','Tutti'],['active','Con avvisi'],['unknown','Dati incompleti'],['ok','Senza avvisi']] as const).map(([key,title])=>
      <button key={key} aria-pressed={key===value} onClick={()=>onChange(key)}
        className={'rounded-full border px-3 py-2 text-sm font-medium '+(key===value?'border-emerald-900 bg-emerald-900 text-white':'border-slate-200 bg-white text-slate-700 hover:bg-emerald-50')}>
        {title} <span className="ml-1 font-bold">{rows.filter(row=>matchesFilter(row,key)).length}</span>
      </button>)}
  </div>
}
