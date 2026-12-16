'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { getSupabaseClient } from '@/config/supabase'
import { activityTarget, inspectionTarget, directoryRows, directorySections, directoryTab, operationTarget, recordTarget, targetHref, type DirectorySection, type DocumentTarget } from '@/services/notebookDirectory'
import { notebookHref } from '@/services/workspaceNavigation'
import type { NotebookEntry } from '@/services/campaignNotebookService'
import { control, secondary, registryError } from './FarmProfileForm'

type FileRow={id:string;title:string;campaign:number;garden_id:string}
type Props={garden:string;year:number;readOnly:boolean}
type LinkRow=DocumentTarget & {document_id:string}
async function pages<T>(read:(offset:number)=>PromiseLike<{data:T[]|null;error:unknown}>) {
  const rows:T[]=[]
  for(;;){
    const {data,error}=await read(rows.length)
    if(error)throw error
    rows.push(...(data??[]))
    if(!data||data.length<100)return rows
  }
}
function useList<T>(read:()=>Promise<T[]>,dependencies:React.DependencyList){
  const [rows,setRows]=useState<T[]>([])
  const [error,setError]=useState('')
  const [ready,setReady]=useState(false)
  useEffect(()=>{
    let current=true
    setReady(false);setRows([]);setError('')
    read().then(result=>{if(current){setRows(result);setReady(true)}})
      .catch(e=>{if(current)setError(registryError(e))})
    return ()=>{current=false}
    // Callers supply all values that affect the query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },dependencies)
  return {rows,error,ready}
}
function client(){
  const db=getSupabaseClient()
  if(!db)throw Error('Connessione non disponibile.')
  return db
}
function download(garden:string,id:string){
  return '/api/quaderno/documents?'+new URLSearchParams({garden,id})
}

export function RecordDocuments(props:Props & {target:DocumentTarget}){
  const [open,setOpen]=useState(false)
  return <details className="my-2 rounded-lg border p-2 text-sm" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer">Documenti collegati</summary>
    {open&&<RecordFileList {...props}/>}
  </details>
}
function RecordFileList({garden,year,readOnly,target}:Props & {target:DocumentTarget}){
  const [revision,setRevision]=useState(0)
  const [selected,setSelected]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const globalRecord=['farm_profiles','farm_operators','farm_equipment'].includes(target.target_table)
  const links=useList(async()=>pages<{document_id:string;file:FileRow}>(offset=>{
    let query=client().from('notebook_document_links').select('document_id,file:notebook_documents!inner(id,title,campaign,garden_id)')
      .eq('target_table',target.target_table).eq('target_id',target.target_id).eq('event_kind',target.event_kind)
    if(!globalRecord)query=query.eq('garden_id',garden)
    return query.order('document_id').range(offset,offset+99).returns<{document_id:string;file:FileRow}[]>()
  }),[garden,target.target_table,target.target_id,target.event_kind,globalRecord,revision])
  const files=useList(async()=>readOnly?[]:pages<FileRow>(offset=>client().from('notebook_documents').select('id,title,campaign,garden_id')
    .eq('garden_id',garden).order('title').order('id').range(offset,offset+99)),[garden,readOnly])
  return <div className="my-2 space-y-2">
    {links.ready&&!links.rows.length&&<p>Nessun documento collegato.</p>}
    {links.rows.map(({file})=><p key={file.id}><a className="underline" href={download(file.garden_id,file.id)}>Scarica {file.title}</a>
      {' · '}<Link className="underline" target="_blank" rel="noreferrer" href={notebookHref({garden:file.garden_id,year:file.campaign,tab:directoryTab,detail:'documents:'+file.id})}>Apri nel fascicolo</Link></p>)}
    {!readOnly&&files.ready&&links.ready&&<div className="flex flex-wrap items-end gap-2">
      <label>Documento del fascicolo<select className={control} value={selected} onChange={e=>setSelected(e.target.value)}>
        <option value="">Scegli documento</option>{files.rows.filter(f=>!links.rows.some(l=>l.document_id===f.id)).map(f=><option key={f.id} value={f.id}>{f.title} · {f.campaign}</option>)}
      </select></label>
      <button type="button" className={secondary} disabled={busy||!selected} onClick={async()=>{
        setBusy(true);setError('')
        try{const {error}=await client().from('notebook_document_links').upsert({garden_id:garden,document_id:selected,...target},
          {onConflict:'document_id,target_table,target_id,event_kind',ignoreDuplicates:true})
          if(error)throw error
          setRevision(r=>r+1);setSelected('')
        }catch(e){setError(registryError(e))}finally{setBusy(false)}
      }}>Collega documento</button>
    </div>}
    <Link className="underline" target="_blank" rel="noreferrer" href={notebookHref({garden,year,tab:directoryTab,detail:'documents'})}>Apri il fascicolo in una nuova scheda</Link>
    {(links.error||files.error||error)&&<p role="alert">{links.error||files.error||error}</p>}
  </div>
}

export function FileTargets({garden,year,documentId,entries,readOnly,company=false}:Props & {documentId:string;entries:NotebookEntry[];company?:boolean}){
  const [section,setSection]=useState<DirectorySection|'operations'|'activities'|'inspections'>(company?'farm_profiles':'farm_parcels')
  const [selected,setSelected]=useState<string[]>([])
  const [revision,setRevision]=useState(0)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const links=useList(()=>pages<LinkRow>(offset=>client().from('notebook_document_links').select('document_id,target_table,target_id,event_kind,label')
    .eq('garden_id',garden).eq('document_id',documentId).order('target_table').order('target_id').order('event_kind').range(offset,offset+99)),[garden,documentId,revision])
  const choices=useList(async()=>{
    if(readOnly)return []
    if(section==='operations')return entries.map(operationTarget)
    const db=client()
    if(section==='activities'){
      const rows=await pages<{id:string;operation:string;occurred_on:string}>(offset=>db.from('notebook_operation_records')
        .select('id,operation,occurred_on').eq('garden_id',garden).neq('operation','Calcola botte')
        .order('occurred_on',{ascending:false}).order('id').range(offset,offset+99))
      return rows.map(activityTarget)
    }
    if(section==='inspections'){
      const rows=await pages<{payload:{id:string;date:string;parcel:string;finding:string}}>(offset=>db.from('notebook_monitoring_register')
        .select('payload').eq('garden_id',garden).eq('payload->>kind','ispezione')
        .order('sequence',{ascending:false}).range(offset,offset+99))
      return rows.map(row=>inspectionTarget(row.payload))
    }
    const rows=await directoryRows(db,garden,section)
    if(!company)return rows.map(row=>recordTarget(section,row))
    const plots=await pages<{farm_id:string}>(offset=>db.from('farm_parcels').select('farm_id')
      .eq('garden_id',garden).order('id').range(offset,offset+99))
    const farms=new Set(plots.map(plot=>plot.farm_id))
    return rows.filter(row=>farms.has(row.id)).map(row=>recordTarget(section,row))
  },[garden,section,entries,readOnly,company])
  const key=(t:DocumentTarget)=>[t.target_table,t.target_id,t.event_kind].join(':')
  const mutate=async(action:()=>PromiseLike<{error:unknown}>)=>{
    setBusy(true);setError('')
    try{const {error}=await action();if(error)throw error
      setSelected([]);setRevision(r=>r+1)
    }catch(e){setError(registryError(e))}finally{setBusy(false)}
  }
  return <div className="my-2 space-y-2 rounded-lg bg-gray-50 p-3">
    <h4 className="font-semibold">Schede collegate</h4>
    {links.ready&&!links.rows.length&&<p>Nessuna scheda collegata.</p>}
    {links.rows.map(t=>{
      const href=targetHref(garden,year,t,entries)
      return <div key={key(t)} className="flex flex-wrap items-center gap-3">
        {href?<Link className="underline" href={href}>{t.label}</Link>:<span>{t.label} · Scheda non disponibile</span>}
        {!readOnly&&<button type="button" disabled={busy} className="underline" aria-label={'Scollega '+t.label} onClick={()=>mutate(()=>client()
          .from('notebook_document_links').delete().match({garden_id:garden,document_id:documentId,target_table:t.target_table,target_id:t.target_id,event_kind:t.event_kind}))}>Scollega</button>}
      </div>
    })}
    {!readOnly&&<fieldset disabled={busy} className="space-y-2">
      {company?<p>Collega il PDF all’azienda per consultarlo dagli altri orti associati.</p>:<label>Tipo di scheda<select className={control} value={section} onChange={e=>{setSection(e.target.value as typeof section);setSelected([])}}>
        {Object.entries(directorySections).map(([v,n])=><option key={v} value={v}>{n}</option>)}<option value="operations">Operazioni</option><option value="activities">Attività del diario</option><option value="inspections">Ispezioni</option>
      </select></label>}
      <div className="max-h-48 overflow-auto">{choices.rows.filter(t=>!links.rows.some(l=>key(l)===key(t))).map(t=>
        <label key={key(t)} className="flex items-center gap-2 py-1"><input type="checkbox" checked={selected.includes(key(t))}
          onChange={e=>setSelected(e.target.checked?[...selected,key(t)]:selected.filter(v=>v!==key(t)))}/>{t.label}</label>)}</div>
      <button type="button" className={secondary} disabled={!selected.length||!links.ready} onClick={()=>mutate(()=>client().from('notebook_document_links')
        .upsert(choices.rows.filter(t=>selected.includes(key(t))).map(t=>({...t,document_id:documentId,garden_id:garden})),
          {onConflict:'document_id,target_table,target_id,event_kind',ignoreDuplicates:true}))}>Collega schede selezionate</button>
    </fieldset>}
    {(error||links.error||choices.error)&&<p role="alert">{error||links.error||choices.error}</p>}
  </div>
}


export function AllGardenDocuments({gardens}:{gardens:{id:string;name:string}[]}){
  const [query,setQuery]=useState('')
  const files=useList(()=>pages<FileRow>(offset=>client().from('notebook_documents').select('id,title,campaign,garden_id')
    .order('title').order('id').range(offset,offset+99)),[])
  const found=files.rows.filter(f=>f.title.toLocaleLowerCase('it').includes(query.toLocaleLowerCase('it')))
  return <div className="space-y-2 py-2">
    <label data-notebook-filters>Cerca per titolo<input className={control} value={query} onChange={e=>setQuery(e.target.value)}/></label>
    {files.error&&<p role="alert">{files.error}</p>}
    {files.ready&&!found.length&&<p>Nessun documento trovato.</p>}
    <ul className="divide-y">{found.map(f=><li key={f.id} className="py-2">
      <Link className="underline" href={notebookHref({garden:f.garden_id,year:f.campaign,tab:directoryTab,detail:'documents:'+f.id})}>{f.title}</Link>
      {' · '}{gardens.find(g=>g.id===f.garden_id)?.name} · {f.campaign}
    </li>)}</ul>
  </div>
}
