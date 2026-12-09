'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { BookOpen, ChevronRight, Droplets, FlaskConical, Map, Plus, ShoppingBasket, Sprout, X } from 'lucide-react'
import { getSupabaseClient } from '@/config/supabase'
import { useWorkspaceLinks } from './TopBar'
import { useRegistrationDay } from '@/components/quaderno/useRegistrationDay'
import { loadExecutionPlans,loadPlannerLinks,registrationReminders, type RegistrationReminder } from '@/services/registrationReminders'
import { recentOperations, type NotebookEntry } from '@/services/campaignNotebookService'
import { notebookHref, entryKey } from '@/services/workspaceNavigation'
import { gardenManagementHref } from '@/lib/gardens/navigation'
import type { Garden } from '@/types'

export function TodayActions({garden}:{garden:string}) {
  const links=useWorkspaceLinks()
  const modal=useRef<HTMLDialogElement>(null)
  const choices=[
    ['/app/harvest','Raccolta','action=add',ShoppingBasket],
    ['/app/irrigation','Irrigazione','action=add',Droplets],
    ['/app/nutrition','Trattamento','tab=treatments',FlaskConical],
    ['/app/plants','Nuova pianta','action=add',Sprout],
  ] as const
  const allowed=choices.filter(([route])=>links.some(link=>link.route===route))
  return <div className="flex flex-wrap gap-2">
    {links.some(item=>item.id==='quaderno') && <Link className="workspace-button" href={notebookHref({garden})}><BookOpen size={17}/>Apri Quaderno</Link>}
    {!!allowed.length && <button className="workspace-button primary" aria-haspopup="dialog" onClick={()=>modal.current?.showModal()}><Plus size={18}/>Registra attività</button>}
    <dialog ref={modal} aria-labelledby="activity-title" className="m-auto w-[min(94vw,420px)] rounded-2xl bg-white p-6 text-inherit shadow-lg backdrop:bg-black/35">
      <div className="flex items-center justify-between"><h2 className="text-xl font-semibold" id="activity-title">Registra attività</h2>
        <button className="p-3" aria-label="Chiudi" onClick={()=>modal.current?.close()}><X size={18}/></button>
      </div>
      {allowed.map(([href,label,query,Icon])=><Link className="workspace-row" key={href} href={href+'?garden='+encodeURIComponent(garden)+'&'+query}>
        <span className="workspace-icon"><Icon size={20}/></span><strong className="flex-1">{label}</strong><ChevronRight size={17}/>
      </Link>)}
    </dialog>
  </div>
}

export function Shortcuts({garden}:{garden:Garden}) {
  const links=useWorkspaceLinks()
  const options=[
    [gardenManagementHref(garden),'Terreni',Map],
    ['/app/nutrition?tab=treatments&garden='+encodeURIComponent(garden.id),'Nutrizione e trattamenti',FlaskConical],
    [notebookHref({garden:garden.id}),'Quaderno di campagna',BookOpen],
  ] as const
  return <section className="workspace-panel"><h2 className="text-lg font-semibold">Accessi rapidi</h2>
    {options.filter(([href])=>links.some(l=>l.route===href.split('?')[0])).map(([href,name,Icon])=>
      <Link key={name} className="workspace-row" href={href}><Icon size={19}/><span className="flex-1 font-medium">{name}</span><ChevronRight size={16}/></Link>)}
  </section>
}

export function RecentOperations({garden,revision}:{garden:string;revision:number}) {
  const today=useRegistrationDay()
  const [pending,setPending]=useState<RegistrationReminder[]>([])
  const [entries,setEntries]=useState<NotebookEntry[]|null>()
  const allowed=useWorkspaceLinks().some(item=>item.id==='quaderno')
  useEffect(()=>{
    if(!allowed)return
    let current=true
    const db=getSupabaseClient()
    if(!db){setEntries(null);return}
    setPending([])
    loadExecutionPlans(db,garden).then(async plans=>{
      const links=await loadPlannerLinks(db,garden,plans.map(p=>p.id))
      if(current)setPending(registrationReminders(plans,{treatment_register:links},garden,today,true))
    }).catch(()=>{if(current)setPending([])})
    recentOperations(db,garden).then(rows=>{if(current)setEntries(rows)},()=>{if(current)setEntries(null)})
    return ()=>{current=false}
  },[garden,allowed,revision,today])
  if(!allowed)return null
  return <section className="workspace-panel">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-semibold">Ultime registrazioni</h2>
      <Link className="text-sm font-semibold text-emerald-800 hover:underline" href={notebookHref({garden,tab:'Operazioni'})}>Vedi tutte</Link>
    </div>
    {pending.length>0&&<Link className="my-3 block rounded-xl bg-amber-50 p-3 text-sm text-amber-950" href={notebookHref({garden,tab:'Controlli',year:Number(pending[0].date.slice(0,4))})}>
      <strong>Verifica nel Quaderno ({pending.length})</strong> · {pending[0].product} · {pending[0].message}
    </Link>}
    {!entries?.length && <p className="mt-4 text-sm text-[#58695f]" role="status">{entries===null?'Registrazioni non disponibili.':entries?'Nessuna registrazione nel Quaderno.':'Caricamento…'}</p>}
    {entries?.map(entry=>{
      const Icon=entry.kind==='Irrigazione'?Droplets:entry.kind==='Raccolta'?ShoppingBasket:['Trattamento','Concimazione'].includes(entry.kind)?FlaskConical:Sprout
      return <Link key={entryKey(entry)} className="workspace-row" href={notebookHref({garden,year:Number(entry.date.slice(0,4)),tab:'Operazioni',detail:entryKey(entry)})}>
        <span className="workspace-icon"><Icon size={20}/></span>
        <div className="min-w-0 flex-1 break-words"><strong>{entry.kind}</strong>{entry.title!==entry.kind && ' · '+entry.title}
          <p className="mt-1 text-[13px] text-[#58695f]">{[entry.crop,entry.parcel,entry.date.split('-').reverse().join('/')].filter(Boolean).join(' · ')}</p>
        </div><ChevronRight size={17}/>
      </Link>
    })}
  </section>
}
