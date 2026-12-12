'use client'
import {useEffect,useState} from 'react'
import {getSupabaseClient} from '@/config/supabase'
import {readNotebookForDisplay} from '@/services/campaignNotebookService'
import {campaignPeriod,campaignYear} from '@/services/notebookCampaign'
import {readNotebookSettings} from '@/services/notebookSettings'
import {loadProductionCycles} from '@/services/productionCycleStorage'
import {planPages} from '@/services/cultivationPlan'
import {localDay,formatAmount} from '@/services/rowAdvice'
import {seasonFacts,seasonSummary,evidenceText} from '@/services/seasonMemory'
import {useAuth} from '@/packages/core/hooks/useAuth'

async function read(garden:string){
  const db=getSupabaseClient()
  if(!db)throw Error()
  const [book,settings,cycles,observations,reviews,rows]=await Promise.all([
    readNotebookForDisplay(db,garden),readNotebookSettings(db,garden),loadProductionCycles(garden),
    planPages(offset=>db.from('season_observations').select('id,source_table,source_id,observed_at,decision,outcome,proposal')
      .eq('garden_id',garden).order('observed_at',{ascending:false}).order('id').range(offset,offset+99)),
    planPages(offset=>db.from('season_share_review').select('id,parent_operation_id,plant_id,evidence,quantity,unit')
      .eq('garden_id',garden).neq('evidence','presenza documentata').order('id').range(offset,offset+99)),
    planPages(offset=>db.from('field_rows').select('id,name').eq('garden_id',garden).order('id').range(offset,offset+99))
  ])
  return {observations,reviews,facts:seasonFacts(book.rows),cycles,rows,start:settings.campaign_start,mode:book.mode}
}
type Source=Awaited<ReturnType<typeof read>>
type Props={garden:string;year?:number;parcel?:string;row?:string}
const fmt=(n:number|null)=>n==null?'n.d.':formatAmount(n)
const control='block w-full min-w-0 rounded-lg border bg-white p-2 text-sm'
function Observation({garden,entry,source,proposal}:{garden:string;entry:Source['facts'][number]['entry'];source:Source;proposal:string}){
  const [note,setNote]=useState('')
  const [decision,setDecision]=useState('verificare')
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [history,setHistory]=useState(()=>source.observations.filter(o=>o.source_id===entry.sourceId&&o.source_table===entry.sourceTable))
  const issues=source.reviews.filter(r=>r.parent_operation_id===entry.sourceId)
  async function save(){
    const db=getSupabaseClient()
    if(!db||!note.trim()||busy)return
    setBusy(true)
    try{
      const {data,error}=await db.from('season_observations').insert({garden_id:garden,source_table:entry.sourceTable,
        source_id:entry.sourceId,decision,outcome:note.trim(),proposal}).select().single()
      if(error){setMessage(error.code==='23505'?'Osservazione già registrata.':'Salvataggio non verificato. Riapri lo storico.');return}
      setHistory(old=>[data,...old])
      setNote('')
      setMessage('Osservazione salvata.')
    }catch{setMessage('Verifica la connessione e riapri lo storico.')}finally{setBusy(false)}
  }
  return <details className="my-2 rounded border bg-white p-2">
    <summary className="cursor-pointer break-words">{entry.date} · {entry.kind} · {entry.title} {entry.crop} {entry.parcel}
      {issues.length>0&&' · Quote da verificare '+issues.length}{history.length>0&&' · Osservazioni '+history.length}</summary>
    <p className="break-all text-xs">Fonte {entry.sourceId}</p>
    {issues.map(r=><p className="break-all text-amber-900" key={r.id}>{r.plant_id} · {r.evidence} · {r.quantity} {r.unit}</p>)}
    {history.map(o=><p key={o.id} className="my-2 break-words">{o.observed_at.slice(0,10)} · {o.decision} · {o.outcome} · {o.proposal}</p>)}
    <div className="space-y-2 print:hidden">
      <p>{proposal}</p>
      <label>Decisione sulla verifica<select className={control} value={decision} onChange={e=>setDecision(e.target.value)}>
        <option value="verificare">Da verificare</option><option value="accettata">Accettata</option><option value="esclusa">Esclusa</option>
      </select></label>
      <label>Esito osservato o motivo<textarea className={control} maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label>
      <button type="button" className="underline" disabled={!note.trim()||busy} onClick={save}>Salva osservazione</button>
      <p role="status">{message}</p>
    </div>
  </details>
}
function Comparison({source,year,parcel,row:initial,garden}:Props & {source:Source}){
  const {facts,cycles,rows,start}=source
  const today=localDay()
  const [current,setCurrent]=useState(year??campaignYear(today,start))
  const [row,setRow]=useState(initial||'')
  const [phase,setPhase]=useState('')
  const [chosen,setChosen]=useState(['',''])
  const phases=Array.from(new Set(facts.flatMap(f=>f.entry.details.bbch_stage==null?[]:[String(f.entry.details.bbch_stage)]))).sort()
  const summaries=chosen.map((id,i)=>{
    const cycle=cycles.find(c=>c.id===id)
    const period=cycle?{from:cycle.fields.start,to:cycle.fields.end}:campaignPeriod(current-i,start)
    const summary=seasonSummary(facts,{period,parcel,row,phase,cycle,cycles,today})
    const area=cycle&&cycle.area>0?cycle.area:null
    const values=[['Interventi e raccolte',summary.selected.length],['Acqua (L)',summary.liters],
      ['Acqua su ciclo (mm)',area&&summary.liters!=null?summary.liters/(area*10000):null],
      ['Azoto (kg)',summary.N],['Fosforo (kg)',summary.P],['Potassio (kg)',summary.K],
      ['Azoto su ciclo (kg/ha)',area&&summary.N!=null?summary.N/area:null],
      ['Trattamenti',summary.treatments],['Raccolta (kg)',summary.kg],['Acqua (L/kg)',summary.litersPerKg]] as const
    return {cycle,period,summary,values}
  })
  const scope=rows.find(r=>r.id===row)?.name||row||parcel||'Tutto il terreno'
  function download(){
    const report=summaries.map(({cycle,period,summary,values})=>({
      scope,phase,period,cycle:cycle?.id,values:Object.fromEntries(values),excluded:summary.ambiguous,
      sources:summary.selected.map(({entry:e})=>({table:e.sourceTable,id:e.sourceId,date:e.date,kind:e.kind,title:e.title}))
    }))
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
    link.download='confronto-campagne-'+current+'.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  }
  return <div className="mt-4 space-y-3 text-sm">
    {source.mode!=='extended'&&<p role="alert">Archivio parziale. Verifica le fonti prima del confronto.</p>}
    <p>Confronta campagne o scegli due cicli completi. Verifica che coltura, superficie e fase siano confrontabili. I valori mancanti sono indicati con n.d.</p>
    <div className="grid gap-3 sm:grid-cols-3">
      <label>Campagna di riferimento<select className={control} value={current} onChange={e=>{setCurrent(+e.target.value);setChosen(['',''])}}>
        {Array.from(new Set([current,campaignYear(today,start),...facts.map(f=>campaignYear(f.entry.date,start))])).sort((a,b)=>b-a).map(y=><option key={y}>{y}</option>)}
      </select></label>
      <label>Filare del confronto<select className={control} disabled={!!initial} value={row} onChange={e=>{setRow(e.target.value);setChosen(['',''])}}>
        <option value="">Tutti i filari</option>{rows.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}
      </select></label>
      <label>Fase BBCH<select className={control} value={phase} onChange={e=>setPhase(e.target.value)}>
        <option value="">Tutte le fasi</option>{phases.map(p=><option key={p}>{p}</option>)}
      </select></label>
    </div>
    <p>Ogni operazione conta una volta. Con il filtro filare o BBCH sono inclusi solo i dati attribuiti esplicitamente. I rapporti per superficie usano gli ettari dell’intero ciclo. Gli apporti non indicano le riserve residue.</p>
    <div className="grid gap-3 md:grid-cols-2">
      {summaries.map(({period,summary:s,values},i)=><section key={i} className="min-w-0 rounded-lg bg-stone-50 p-3">
        <label>{i?'Confronta con':'Periodo principale'}<select className={control} disabled={!!row} value={chosen[i]}
          onChange={e=>setChosen(chosen.map((id,j)=>i===j?e.target.value:id))}>
          <option value="">Campagna {current-i}</option>
          {cycles.filter(c=>!parcel||c.parcel===parcel).map(c=><option key={c.id} value={c.id}>{c.fields.name} · {c.fields.crop} · {c.fields.start}</option>)}
        </select></label>
        <p className="my-2">{period.from} – {period.to}{period.to>today?' · dati fino a oggi':''}</p>
        {!!s.ambiguous&&<p className="text-amber-900">Esclusi per attribuzione incerta o condivisa · {s.ambiguous}</p>}
        {s.selected.length?<dl>{values.map(([label,value])=><div key={label} className="flex justify-between gap-2 border-b py-1"><dt>{label}</dt><dd className="font-semibold tabular-nums">{fmt(value)}</dd></div>)}</dl>:<p>Nessun dato confrontabile.</p>}
        {evidenceText(s).map(t=><p className="mt-2" key={t}>{t}</p>)}
        <details className="mt-3"><summary className="cursor-pointer">Fonti considerate ({s.selected.length})</summary>
          {s.selected.map(({entry:e})=><Observation key={e.sourceTable+e.sourceId} entry={e} source={source} garden={garden}
            proposal={evidenceText(s).join(' ')||'Verifica resa e qualità registrate.'}/>)}
        </details>
      </section>)}
    </div>
    <button type="button" className="rounded-lg border px-3 py-2 print:hidden" onClick={download}>Esporta confronto JSON</button>
    <button type="button" className="ml-2 underline print:hidden" onClick={()=>window.print()}>Stampa pagina</button>
  </div>
}

function MemoryBody(props:Props){
  const [source,setSource]=useState<Source>()
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    let live=true
    read(props.garden).then(s=>{if(live)setSource(s)},()=>{if(live)setFailed(true)})
    return ()=>{live=false}
  },[props.garden])
  if(failed)return <p role="alert">Storico non disponibile. Riapri il confronto per riprovare.</p>
  return source?<Comparison {...props} source={source}/>:<p>Caricamento dello storico…</p>
}

export function SeasonMemory(props:Props){
  const [open,setOpen]=useState(false)
  const {user}=useAuth()
  return <details className="my-3 min-w-0 rounded-xl border border-emerald-200 bg-white p-4 text-slate-900" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer font-semibold">Confronta campagne e cicli colturali</summary>
    {open&&user&&<MemoryBody key={[user.id,props.garden,props.year,props.parcel,props.row].join('/')} {...props}/>}
  </details>
}
