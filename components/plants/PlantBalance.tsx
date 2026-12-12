import {campaignPeriod,campaignYear,type CampaignStart} from '@/services/notebookCampaign'
import {readNotebookSettings} from '@/services/notebookSettings'
import {getSupabaseClient} from '@/config/supabase'
import {localDay} from '@/services/rowAdvice'
import {useState,useEffect} from 'react'
import {plantBalance,type BalanceEntry} from '@/services/plantBalance'

export function PlantBalance({entries,garden,campaignStart}:{entries:BalanceEntry[];garden?:string;campaignStart?:CampaignStart}) {
  const [calendar,setCalendar]=useState<{garden:string;start:CampaignStart}>()
  useEffect(()=>{
    let live=true
    const db=getSupabaseClient()
    if(db&&garden&&entries.length)readNotebookSettings(db,garden).then(s=>{
      if(live)setCalendar({garden,start:s.campaign_start})
    }).catch(()=>{if(live)setCalendar(undefined)})
    return ()=>{live=false}
  },[garden,entries.length>0])
  const start=campaignStart??(calendar&&calendar.garden===garden?calendar.start:undefined)
  const years=start?Array.from(new Set([campaignYear(localDay(),start),...entries.flatMap(e=>{
    const d=e.operationDate||e.date
    return d&&!e.isFieldRowOperation?[campaignYear(d,start)]:[]
  })])).sort((a,b)=>b-a):[]
  const [from,setFrom]=useState('')
  const [to,setTo]=useState('')
  const {groups,missing,work,npk}=plantBalance(entries,from,to)
  if(!entries.length)return null
  return <details className="my-3 rounded-lg border p-3">
    <summary className="cursor-pointer font-semibold">Apporti e lavorazioni della pianta</summary>
    <p className="my-2 text-sm">Solo le operazioni individuali. I totali del filare sono esclusi. Le quote stimate non misurano l’assorbimento.</p>
    {start&&<details className="my-3 rounded-lg bg-stone-50 p-3 text-sm">
      <summary className="cursor-pointer">Confronta le campagne della stessa pianta</summary>
      {years.map(year=>{
        const period=campaignPeriod(year,start)
        const result=plantBalance(entries,period.from,period.to)
        return <section key={year} className="border-b py-2">
          <button type="button" className="font-semibold underline" onClick={()=>{setFrom(period.from);setTo(period.to)}}>Campagna {year}</button>
          <p>{period.from} – {period.to}</p>
          {!result.groups.length&&<p>Nessun apporto quantificabile</p>}
          {result.groups.map((g,i)=><p key={i}>{g.label} {g.product} · {g.amount.toLocaleString('it-IT',{maximumFractionDigits:6})} {g.unit} · {g.origin}</p>)}
          <p>{result.npk.map(n=>n.name+' '+(n.kg==null?'n.d.':n.kg+' kg')).join(' · ')}</p>
        </section>
      })}
    </details>}
    <div className="flex flex-wrap gap-3">
      <label>Dal <input type="date" value={from} max={to} onChange={e=>setFrom(e.target.value)}/></label>
      <label>Al <input type="date" value={to} min={from} onChange={e=>setTo(e.target.value)}/></label>
    </div>
    {from&&to&&from>to?<p role="alert">Controlla le date.</p>:<>
      <ul className="my-2">{groups.map((g,i)=><li key={i}>
        {[g.label,g.product,g.origin].filter(Boolean).join(' · ')} · <strong>{g.amount.toLocaleString('it-IT',{maximumFractionDigits:6})} {g.unit}</strong>
      </li>)}</ul>
      {npk.length>0&&<p>Apporti stimati · {npk.map(({name,kg})=>name+' '+(kg===null?'dati incompleti':kg.toLocaleString('it-IT',{maximumFractionDigits:8})+' kg')).join(' · ')}</p>}
      <p>Lavorazioni individuali · {work}</p>
      {missing>0&&<p>Apporti esclusi per dose relativa o dati incompleti · {missing}</p>}
    </>}
  </details>
}
