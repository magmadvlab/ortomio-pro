'use client'

import { NotebookDocumentTable, type DocumentAssociation } from './NotebookDocumentTable'
import { FileTargets } from './DocumentLinks'
import type { NotebookEntry } from '@/services/campaignNotebookService'
import { useState,useEffect } from 'react'
import { getSupabaseClient } from '@/config/supabase'
import { documentKinds,reviewDossier,type Dossier } from '@/services/notebookDossier'
import { control,primary } from './FarmProfileForm'

type Doc={source_garden?:string;valid_from?:string|null;company_document?:boolean;id:string;campaign:number;title:string;category:string;reference:string;valid_until:string|null;sha256:string;supersedes:string|null;reason:string;created_at:string}
type Case={id:string;case_id:string;version:number;profile:Dossier;assessment:ReturnType<typeof reviewDossier>}
const empty:Dossier={region:'',agency:'',profile:'',intervention:'',marker:'',notice:'',deadline:'',declaredParcel:'',parcel:'',outcome:'',notes:''}
const labels:Record<keyof Dossier,string>={
  received:'Ricezione della richiesta',conversion:'Termine ordinario di conversione',holidays:'Festività escluse (aaaa-mm-gg separate da virgole oppure nessuna)',delivered:'Consegna effettuata il',
  region:'Regione',agency:'Organismo pagatore',profile:'Profilo',intervention:'Intervento e impegni',
  marker:'Controllo',notice:'Protocollo comunicazione',deadline:'Termine indicato',declaredParcel:'ID appezzamento dichiarato',
  parcel:'Appezzamento nel Quaderno',outcome:'Esito comunicato',notes:'Prove, deroghe e riferimenti'
}
const options:Partial<Record<keyof Dossier,string[]>>={profile:['PAC','Solo registro','Da determinare'],marker:['prato','BCAA6','altro','autorita']}
export function NotebookDossier({garden,year,readOnly,parcels,entries,allCampaigns=false,initialDocument}:{entries:NotebookEntry[];allCampaigns?:boolean;initialDocument?:string;garden:string;year:number;readOnly:boolean;parcels:Map<string,string>}){
  const [associations,setAssociations]=useState<DocumentAssociation[]>([])
  const [creating,setCreating]=useState(false)
  const [selectedDocument,setSelectedDocument]=useState(initialDocument??'')
  const [docs,setDocs]=useState<Doc[]>([])
  const [cases,setCases]=useState<Case[]>([])
  const [active,setActive]=useState<Case>()
  const [profile,setProfile]=useState(empty)
  const [available,setAvailable]=useState(false)
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const [rev,setRev]=useState(0)
  const assessment=reviewDossier(year,profile)
  const endpoint='/api/quaderno/documents?garden='+encodeURIComponent(garden)
  useEffect(()=>{
    let current=true
    setAvailable(false)
    const db=getSupabaseClient()
    if(!db)return
    async function read(table:string,columns:string,key:string){
      const rows=[]
      for(;;){
        let query=db!.from(table).select(columns).eq('garden_id',garden)
        if(table==='notebook_cases'||!allCampaigns)query=query.eq('campaign',year)
        query=query.order(key,{ascending:false})
        query=table==='notebook_document_links'
          ? query.order('target_table').order('target_id').order('event_kind')
          : query.order('id')
        const {data,error}=await query.range(rows.length,rows.length+99)
        if(error)throw error
        rows.push(...(data??[]))
        if(!data||data.length<100)return rows
      }
    }
    Promise.all([read('notebook_documents',allCampaigns?'*':'id,campaign,title,category,reference,valid_until,sha256,supersedes,reason,created_at','created_at'),
      allCampaigns ? read('notebook_company_documents','*','created_at') : [],read('notebook_cases','id,case_id,version,profile,assessment','recorded_at'), allCampaigns ? read('notebook_document_links','document_id,target_table,target_id,event_kind,label','document_id') : []]).then(([files,shared,records,links])=>{
        if(current){setAvailable(true);setAssociations(links as unknown as DocumentAssociation[]);setDocs([...files,...shared] as unknown as Doc[]);setCases(records as unknown as Case[])}
      }).catch(()=>{if(current)setMessage('Impossibile leggere il fascicolo. Verifica la connessione e le migrazioni.')})
    return ()=>{current=false}
  },[garden,year,rev,allCampaigns])
  const run=async(action:()=>Promise<void>)=>{
    if(busy)return
    setBusy(true);setMessage('')
    try{await action();setMessage('Salvato nel fascicolo.');setRev(r=>r+1)}
    catch{setMessage('Salvataggio non confermato. Controlla i dati e aggiorna prima di riprovare.')}
    finally{setBusy(false)}
  }
  function download(){
    const body=JSON.stringify({garden,year,documents:docs,cases,transmission:'Nessun invio al SIAN'},null,2)
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([body],{type:'application/json'}))
    a.download='indice-fascicolo-'+year+'.json'
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  return <details open={allCampaigns||undefined} className="mb-4 rounded-xl border p-4 text-sm">
    <summary className="cursor-pointer font-semibold">{allCampaigns?'Documenti di tutte le campagne':'Documenti privati e pratiche PAC · '+year}</summary>
    <p className="my-3">I PDF aziendali collegati alla scheda azienda sono consultabili dagli orti della stessa azienda a cui hai accesso. Puoi registrare una prova già sottoscritta. Il caricamento non appone firme.</p>
    {allCampaigns && <NotebookDocumentTable docs={docs} associations={associations} garden={garden} year={year}
      entries={entries} endpoint={endpoint} ready={available} create={readOnly?undefined:()=>setCreating(true)}
      actions={id=><><button type="button" className="ml-2 underline" aria-expanded={selectedDocument===id}
        onClick={()=>setSelectedDocument(selectedDocument===id?'':id)}>Schede collegate</button>
        {selectedDocument===id && <FileTargets key={id} garden={garden} year={docs.find(doc=>doc.id===id)?.campaign??year}
          entries={entries} documentId={id} company={!!docs.find(doc=>doc.id===id)?.company_document} readOnly={readOnly}/>}</>}/>}
    {!readOnly&&(!allCampaigns||creating)&&<form onSubmit={event=>{
      event.preventDefault()
      const form=event.currentTarget
      const data=new FormData(form)
      data.set('campaign',String(year))
      if(allCampaigns)data.set('company_document','true')
      void run(async()=>{
        const res=await fetch(endpoint,{method:'POST',body:data})
        if(!res.ok)throw new Error()
        const result=await res.json()
        if(result.id)setSelectedDocument(result.id)
        form.reset()
        setCreating(false)
      })
    }}>
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">Archivia documento · {year}</legend>
        <label>Categoria<select className={control} name="category">{documentKinds.map(k=><option key={k}>{k}</option>)}</select></label>
        <label>Titolo<input name="title" className={control} maxLength={200} required/></label>
        <label>Riferimento libero<input className={control} name="reference" maxLength={250}/></label>
        {allCampaigns&&<label>Validità dal<input type="date" name="valid_from" className={control}/></label>}
        <label>Valido fino al<input type="date" name="valid_until" className={control}/></label>
        <label>Sostituisce<select name="supersedes" className={control}><option value="">Nuovo documento</option>
          {docs.filter(doc=>!doc.source_garden&&(!allCampaigns||doc.company_document)&&doc.campaign===year&&!docs.some(d=>d.supersedes===doc.id)).map(doc=><option key={doc.id} value={doc.id}>{doc.title}</option>)}</select></label>
        <label>Motivo della sostituzione<input name="reason" maxLength={500} className={control}/></label>
        <label className="min-w-0">{allCampaigns?'PDF fino a 4 MB':'PDF, PNG o JPEG fino a 4 MB'}<input name="file" type="file" accept={allCampaigns?'application/pdf':'image/jpeg,image/png,application/pdf'} className={control} required/></label>
        <button className={primary}>Archivia documento</button>
        {allCampaigns&&<button type="button" onClick={()=>setCreating(false)}>Annulla</button>}
      </fieldset>
    </form>}
    {!allCampaigns&&<ul className="my-3 divide-y">{docs.map(doc=><li className="break-words py-2" key={doc.id}>
      <a className="underline" href={endpoint+'&id='+doc.id}>{doc.category} · {doc.title}</a> {allCampaigns&&' · '+doc.campaign} {doc.reference} {doc.valid_until&&' · Scadenza '+doc.valid_until}
      {docs.some(d=>d.supersedes===doc.id)&&' · Sostituito'} {doc.reason}
      <button type="button" className="ml-2 underline" aria-expanded={selectedDocument===doc.id}
        onClick={()=>setSelectedDocument(selectedDocument===doc.id?'':doc.id)}>Schede collegate a {doc.title}</button>
      {selectedDocument===doc.id&&<FileTargets key={doc.id} garden={garden} year={doc.campaign} entries={entries} documentId={doc.id} readOnly={readOnly}/>}</li>)}</ul>}
    {allCampaigns&&<p role="status">{message}</p>}
    {!allCampaigns&&<>
    <h3 className="my-3 font-semibold">Controlli e comunicazioni · {year}</h3>
    <div className="flex flex-wrap gap-2">
      {!readOnly&&<button className="underline" onClick={()=>{setActive(undefined);setProfile(empty)}}>Nuova pratica</button>}
      {cases.map(c=><button key={c.id} className="underline" onClick={()=>{setActive(c);setProfile({...empty,...c.profile})}}>{c.profile.notice||c.profile.intervention} · v{c.version}</button>)}
    </div>
    {active&&<p className="my-2 break-all">ID pratica · {active.case_id}</p>}
    <form onSubmit={event=>{
      event.preventDefault()
      void run(async()=>{
        const db=getSupabaseClient()
        if(!db)throw new Error()
        const {data,error}=await db.from('notebook_cases').insert({garden_id:garden,campaign:year,profile,assessment,
          case_id:active?.case_id??crypto.randomUUID(),version:(active?.version??0)+1}).select('id,case_id,version,profile,assessment').single()
        if(error)throw error
        setActive(data)
      })
    }}>
      <fieldset disabled={busy||readOnly} className="my-3 grid gap-3 sm:grid-cols-2">
        {(Object.keys(labels) as (keyof Dossier)[]).map(k=>{
          if(['received','conversion','holidays','delivered'].includes(k)&&profile.marker!=='autorita')return null
          const choices=k==='parcel'?[...parcels.keys()]:options[k]
          const onChange=(event:React.ChangeEvent<HTMLInputElement|HTMLSelectElement>)=>setProfile({...profile,
            ...(k==='marker'?{received:'',conversion:'',holidays:'',delivered:''}:{}),[k]:event.target.value})
          return <label key={k}>{labels[k]}{choices?<select value={profile[k]??''} className={control} onChange={onChange}>
            <option value="">Da verificare</option>{choices.map(v=><option value={v} key={v}>{k==='parcel'?parcels.get(v):v==='autorita'?'Richiesta elettronica anticipata dell’autorità':v}</option>)}</select>:
            <input type={['deadline','received','conversion','delivered'].includes(k)?'date':'text'} value={profile[k]??''} className={control} maxLength={500} required={k==='intervention'} onChange={onChange}/>}</label>
        })}
        {!readOnly&&<button className={primary}>Salva versione pratica</button>}
      </fieldset>
    </form>
    <ul className="list-disc space-y-1 pl-5">{assessment.checks.map(text=><li key={text}>{text}</li>)}</ul>
    <p className="my-2">Verifica con il CAA. Nessun invio al SIAN. L’indice raccoglie i riferimenti e le impronte dei file. Scarica gli originali separatamente.</p>
    <button className="underline" onClick={download} disabled={!available||(!docs.length&&!cases.length)}>Scarica indice del fascicolo</button>
    <p role="status">{message}</p>
    </>}
  </details>
}
