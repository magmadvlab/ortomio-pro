'use client'
import {useRef,useState} from 'react'
import {parseTechnicalFile,technicalReview,type Review} from '@/services/notebookTechnicalReview'
import {saveLedger} from '@/services/notebookLedger'
import type {NotebookEntry,NotebookData} from '@/services/campaignNotebookService'
import type {CampaignPeriod} from '@/services/notebookCampaign'
import {catalogNumber} from '@/services/ministryCatalog'

export function NotebookTechnicalReview({garden,entries,period,parcel,logs,nitrates}:{garden:string;entries:NotebookEntry[];period:CampaignPeriod;parcel:string;logs:NotebookData['fertilizer_application_logs'];nitrates:boolean}){
  const [results,setResults]=useState<Review[]>()
  const [error,setError]=useState('')
  const attempt=useRef(0)
  function template(){
    const dates={fonte:'',dal:'',al:''}
    const unique=<T,>(values:T[])=>Array.from(new Map(values.map(v=>[JSON.stringify(v),v])).values())
    const fitosanitari=unique(entries.filter(e=>e.kind==='Trattamento').map(e=>({...dates,
      numero:catalogNumber(String(e.details.registration_number??'')),coltura:e.crop,avversita:e.details.target_pest??'',
      unita:'',ammesso:null,bio:null,minHa:null,maxHa:null,maxAnnoHa:null,passaggiAnno:null,giorni:null,rameGrammiPerUnita:null,etichetta:'',sds:null})))
    const concimi=unique(entries.flatMap(e=>e.fertilization?.products.map(p=>({...dates,idProdotto:p.inventoryId,bio:null}))??[]))
    const piani=nitrates?unique(entries.filter(e=>e.kind==='Concimazione'&&e.parcelId).map(e=>({...dates,appezzamento:e.parcelId,zona:'',pianoNRefluiHa:null,limiteNRefluiHa:null}))):[]
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify({orto:garden,storicoDal:null,fitosanitari,concimi,piani},null,2)],{type:'application/json'}))
    a.download='fonti-quaderno.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  return <details className="mb-4 space-y-3 rounded-xl border p-4 text-sm">
    <summary className="cursor-pointer font-semibold">Confronto con etichette e piani aziendali</summary>
    <p>Il modello contiene i riferimenti di tutto lo storico dell’orto. Completa le fonti per data come indicato nel manuale e rimuovi le righe non documentate. Il file rimane sul dispositivo. I risultati riguardano il filtro corrente.</p>
    <button className="underline" onClick={template}>Scarica modello JSON</button>
    <label className="block">Carica fonti verificate<input className="block max-w-full" type="file" accept=".json" onChange={async e=>{
      const id=++attempt.current
      const file=e.target.files?.[0]
      setResults(undefined);setError('')
      if(!file)return
      try{
        if(file.size>2*1024*1024)throw Error('Massimo 2 MB.')
        const raw=await file.text()
        if(id!==attempt.current)return
        setResults(technicalReview(entries,parseTechnicalFile(JSON.parse(raw),garden),period,parcel,logs,nitrates))
      }catch(err){if(id===attempt.current)setError(err instanceof Error?err.message:'File non leggibile')}
    }}/></label>
    {error&&<p role="alert">{error}</p>}
    {results&&<>
      <p>Confronto sui dati forniti. Nessuna autorizzazione automatica. I cumulati sono per anno solare, fino al giorno indicato incluso. Verifica le fonti e la completezza dello storico.</p>
      {results.length?<button className="underline" onClick={()=>saveLedger('confronto-'+period.to,[['Evento','Data','Unità','Voce','Osservazioni'],...results.map(r=>[r.event,r.date,r.plot,r.title,r.notes.join(' · ')])])}>Esporta confronto CSV</button>:<p>Nessun intervento pertinente.</p>}
      <ul>{results.map(r=><li className="border-t py-2" key={r.event}><strong>{r.date} · {r.plot} · {r.title}</strong>
        {r.notes.map((note,i)=><p key={i}>{note}</p>)}</li>)}</ul>
    </>}
  </details>
}
