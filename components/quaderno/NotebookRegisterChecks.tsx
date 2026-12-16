'use client'

import type {CampaignPeriod} from '@/services/notebookCampaign'
import {useEffect,useState} from 'react'
import {readRegisterReport} from '@/services/notebookRegisterReport'
import {planClient} from './PlanList'

export function NotebookRegisterChecks({garden,year,period}:{garden:string;year:number;period:CampaignPeriod}){
  const [sections,setSections]=useState<Awaited<ReturnType<typeof readRegisterReport>>>()
  const [error,setError]=useState(false)
  const [version,setVersion]=useState(0)
  useEffect(()=>{
    let current=true
    readRegisterReport(planClient(),garden,period.from,period.to).then(result=>{
      if(current){setSections(result);setError(false)}
    },()=>{if(current)setError(true)})
    return ()=>{current=false}
  },[garden,period.from,period.to,version])
  return <details className="mb-4 rounded-xl border p-4 text-sm">
    <summary className="cursor-pointer font-semibold">Verifica catasto, rotazioni e fertilizzazione · {year}</summary>
    {error?<p role="alert">Lettura non riuscita. <button onClick={()=>setVersion(n=>n+1)}>Riprova</button></p>:
      !sections?<p>Caricamento…</p>:!sections.length?<p>Nessun dato condiviso per la selezione.</p>:
      sections.map(section=><section key={section.title}><h4 className="mt-3 font-semibold">{section.title} ({section.rows.length})</h4>
        <ul>{section.rows.map((row,i)=><li key={i}>{row.filter(Boolean).join(' · ')}</li>)}</ul></section>)}
  </details>
}
