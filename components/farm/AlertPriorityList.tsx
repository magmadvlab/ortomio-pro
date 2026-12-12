import {SeasonMemory} from '@/components/quaderno/SeasonMemory'
import Link from 'next/link'
import { ArrowRight, CircleCheck, CircleHelp, TriangleAlert } from 'lucide-react'
import { gardenManagementHref } from '@/lib/gardens/navigation'
import { checks, type OverviewRow } from './fieldOverview'
import { WeatherStrip } from './WeatherStrip'

const badges={
  critical:['Urgente','bg-red-100 text-red-900'],
  warning:['Attenzione','bg-amber-100 text-amber-950'],
  unknown:['Dati incompleti','bg-slate-100 text-slate-700'],
  ok:['Senza avvisi','bg-emerald-50 text-emerald-900']
} as const
const actions={
  water:['Apri irrigazione','/app/irrigation?'],
  treatment:['Apri trattamenti','/app/nutrition?tab=treatments&'],
  harvest:['Apri raccolti','/app/harvest?']
} as const

export function AlertPriorityList({rows,activeId}:{rows:OverviewRow[];activeId?:string}){
  return <div className="space-y-4">{rows.map(({garden,issues,items,status,missing})=>{
    const [label,color]=badges[status]
    const Icon=status==='ok'?CircleCheck:status==='unknown'?CircleHelp:TriangleAlert
    const href=gardenManagementHref(garden)
    return <article key={garden.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h2 className="break-words text-lg font-bold">{garden.name}</h2>
          <span className={'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold '+color}><Icon size={16}/>{label}</span>
        </div>
        <Link href={href} className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-800 hover:underline">Apri terreno <ArrowRight size={16}/></Link>
      </header>
      {issues.map(a=>{
        const action=Object.hasOwn(actions,a.category)?actions[a.category as keyof typeof actions]:undefined
        return <div key={a.category} className={'mx-4 mb-3 flex flex-wrap items-center justify-between gap-4 rounded-xl p-4 sm:mx-6 '+(a.severity==='critical'?'bg-red-50':'bg-amber-50')}>
          <div className="min-w-0 flex-1 basis-64">
            <h3 className="font-semibold">{checks[a.category]}{issues.length>1?' · '+badges[a.severity][0]:''}</h3>
            <p className="mt-1 text-sm">{a.message}</p>
            {a.category==='water' && <p className="mt-1 text-sm text-slate-700">Stima indicativa. Controlla il terreno e le ultime irrigazioni prima di decidere quanto irrigare.</p>}
          </div>
          {action && <Link className="rounded-lg bg-emerald-900 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-800"
            href={action[1]+'garden='+encodeURIComponent(garden.id)}>{action[0]} →</Link>}
          {a.category==='disease' && (activeId===garden.id?<Link className="font-semibold text-emerald-800 underline" href="/app/health">Apri Salute</Link>:
            <p className="text-sm">Verifica i sintomi sul posto. Per il consulto apri Salute con {garden.name} come terreno attivo.</p>)}
        </div>
      })}
      {missing.length>0 && <p className="px-4 pb-4 text-sm text-slate-700 sm:px-6">{items.length?
        'Controlli non disponibili per '+missing.map(k=>checks[k].toLowerCase()).join(', ')+'.':
        'Nessun controllo disponibile. Verifica le coordinate del terreno e riprova ad aggiornare.'}</p>}
      {items.length>0 && <details className="border-t border-slate-100 px-4 py-3 text-sm sm:px-6">
        <summary className="cursor-pointer font-medium text-emerald-900">Dettaglio dei controlli ({items.length}/{Object.keys(checks).length})</summary>
        <ul className="mt-2 divide-y divide-slate-100">{items.map(a=><li key={a.category} className="flex flex-wrap justify-between gap-2 py-2">
          <span><strong>{checks[a.category]}</strong> · {a.message}</span>
          <time className="text-slate-600" dateTime={a.computedAt}>{new Date(a.computedAt).toLocaleString('it-IT',{dateStyle:'short',timeStyle:'short'})}</time>
        </li>)}</ul>
      </details>}
      <SeasonMemory garden={garden.id}/>
      {garden.coordinates && <WeatherStrip lat={garden.coordinates.latitude} lon={garden.coordinates.longitude}/>}
    </article>
  })}</div>
}
