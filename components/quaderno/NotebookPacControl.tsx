import {useEffect,useState} from 'react'
import {loadProductionCycles} from '@/services/productionCycleStorage'
import type {ProductionCycle} from '@/services/productionCycleRegister'
import type {CampaignPeriod} from '@/services/notebookCampaign'
import type {ElaborationEntry} from '@/services/notebookOperationEntries'
import {pacChecks,type PacControls,type PacDocument} from '@/services/notebookPacControl'
import {planPages} from '@/services/cultivationPlan'
import {planClient} from './PlanList'

export function NotebookPacControl({garden,year,period,parcel,parcels,events,enabled}:{enabled:PacControls;garden:string;year:number;period:CampaignPeriod;parcel:string;parcels:Map<string,string>;events:ElaborationEntry[]}){
  const [data,setData]=useState<{cycles:ProductionCycle[];docs:PacDocument[]}>()
  const [error,setError]=useState(false)
  const [retry,setRetry]=useState(0)
  useEffect(()=>{
    let current=true
    setError(false);setData(undefined)
    Promise.all([loadProductionCycles(garden),planPages(offset=>planClient().from('notebook_documents')
      .select('id,campaign,title,reference,valid_from,valid_until,supersedes,notebook_document_links(target_table,target_id)')
      .eq('garden_id',garden).order('id').range(offset,offset+99))]).then(([cycles,docs])=>{
        if(current)setData({cycles,docs})
      }).catch(()=>{if(current)setError(true)})
    return ()=>{current=false}
  },[garden,retry])
  const plots=new Map(parcels)
  for(const cycle of data?.cycles??[])if(cycle.year===year&&!plots.has(cycle.parcel))plots.set(cycle.parcel,cycle.parcel)
  const selected=[...plots].filter(([id])=>!parcel||id===parcel)
  return <section aria-label="Controlli PAC" className="mb-4 space-y-3 rounded-xl border p-4 text-sm">
    <h2 className="font-semibold">PAC · {enabled.sra && enabled.eco ? 'SRA ed ecoschemi' : enabled.sra ? 'SRA' : 'Ecoschemi'} · {year}</h2>
    <p>Confronta impegni dichiarati, documenti e operazioni. L’ammissibilità va verificata sul bando della campagna.</p>
    {error?<p role="alert">Lettura dei dati PAC non riuscita. <button onClick={()=>setRetry(n=>n+1)}>Riprova</button></p>:
      !data?<p>Caricamento dei dati PAC…</p>:!selected.length?<p>Appezzamento da identificare.</p>:selected.map(([id,name])=>{
        const results=pacChecks(data.cycles,data.docs,events,id,year,period,enabled)
        return <section key={id} className="border-t pt-2"><h3 className="font-semibold">{name}</h3>
          {!results.length&&<p>Ciclo produttivo mancante per la campagna selezionata.</p>}
          {results.map(({cycle,missing,measures,events:records,none})=><div key={cycle.id} className="my-2 space-y-1">
            <h4>{cycle.fields.name} · {cycle.fields.crop}</h4>
            {missing.map(label=><p key={label}>{label}</p>)}
            {none.map(label=><p key={label}>{label}</p>)}
            {measures.map(({flag,files,gaps})=><div key={flag}><strong>{flag}</strong>
              <p>{gaps.length?'Dati per la verifica incompleti':'Dati documentali disponibili per la verifica'}</p>
              <ul>{gaps.map(label=><li key={label}>{label}</li>)}</ul>
              {files.map(doc=><p key={doc.id}>Documento · {doc.title}</p>)}
            </div>)}
            {measures.length>0&&<details><summary>Operazioni sul campo nel periodo del ciclo ({records.length})</summary>
              <ul>{records.map(e=><li key={JSON.stringify([e.sourceTable,e.sourceId,e.kind])}>{e.date} · {e.title}</li>)}</ul></details>}
          </div>)}
        </section>
      })}
  </section>
}
