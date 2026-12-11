'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { getSupabaseClient } from '@/config/supabase'
import { directoryRows, directorySections, directoryTab, estateKinds, isDirectorySection, recordTarget, type DirectorySection, type DirectoryRow } from '@/services/notebookDirectory'
import { notebookHref } from '@/services/workspaceNavigation'
import { control, secondary, registryError } from './FarmProfileForm'
import { NotebookFarmProfile } from './NotebookFarmProfile'
import { FarmResources } from './FarmResources'
import { AllGardenDocuments, RecordDocuments } from './DocumentLinks'

const supplierTypes:Record<string,string>={SEED:'Sementi',FERTILIZER:'Fertilizzanti',PESTICIDE:'Fitosanitari',EQUIPMENT:'Attrezzature',SERVICE:'Servizi'}
const statuses:Record<string,string>={APPROVED:'Approvato',CONDITIONAL:'Con riserva',SUSPENDED:'Sospeso',REJECTED:'Respinto'}
type Props={garden:string;year:number;parcel?:string;detail:string;readOnly:boolean;children:React.ReactNode;gardens:{id:string;name:string}[]}
export function NotebookDirectory({garden,year,parcel,detail,readOnly,children,gardens}:Props){
  const [searchAll,setSearchAll]=useState(false)
  const [section,id]=detail.split(':')
  const href=(detail:string)=>notebookHref({garden,year,parcel,tab:directoryTab,detail})
  return <section className="space-y-4">
    <h2 className="text-xl font-semibold">{directoryTab}</h2>
    <nav aria-label="Anagrafiche del Quaderno" className="flex flex-wrap gap-2">
      {Object.entries({...directorySections,documents:'Gestione documenti'}).map(([key,title])=>
        <Link key={key} className={secondary} aria-current={section===key?'page':undefined} href={href(key)}>{title}</Link>)}
    </nav>
    {section==='documents'?<>
      {gardens.length>1&&<details className="rounded-lg border p-3" onToggle={e=>setSearchAll(e.currentTarget.open)}>
        <summary className="cursor-pointer">Cerca documenti in tutti i miei orti</summary>{searchAll&&<AllGardenDocuments gardens={gardens}/>}
      </details>}
      {children}</>:isDirectorySection(section)&&<DirectoryList key={garden+section} {...{garden,year,section,id,readOnly,href}}/>}
  </section>
}

function DirectoryList({garden,year,section,id,readOnly,href}:Omit<Props,'children'|'detail'|'gardens'> & {
  section:DirectorySection;id?:string;href:(detail:string)=>string
}){
  const [rows,setRows]=useState<DirectoryRow[]>([])
  const [related,setRelated]=useState<DirectoryRow[]>([])
  const [ready,setReady]=useState(false)
  const [revision,setRevision]=useState(0)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  useEffect(()=>{
    let current=true
    const db=getSupabaseClient()
    setReady(false);setError('')
    if(!db){setError('Connessione non disponibile.');return}
    const other=section==='farm_estates'?'farm_parcels':section==='farm_parcels'?'farm_estates':null
    Promise.all([directoryRows(db,garden,section),other?directoryRows(db,garden,other):[]])
      .then(([list,related])=>{if(current){setRows(list);setRelated(related);setReady(true)}})
      .catch(e=>{if(current)setError(registryError(e))})
    return ()=>{current=false}
  },[garden,section,revision])
  const row=rows.find(item=>item.id===id)
  const supplier=section==='contractors'||section==='certified_suppliers'
  const resource=section==='farm_equipment'||section==='farm_operators'
  function settings(farmId?:string){
    const params=new URLSearchParams({section:'farm',garden,returnTo:href(id?section+':'+id:section)})
    if(farmId)params.set('farm',farmId)
    return '/app/settings?'+params
  }
  async function save(form:HTMLFormElement){
    const db=getSupabaseClient()
    if(!db||busy||readOnly)return
    const data=new FormData(form)
    const field=(k:string)=>String(data.get(k)??'').trim()
    setBusy(true);setError('')
    try{
      const table=supplier?'certified_suppliers':section
      const values=section==='farm_parcels'?{estate_id:field('estate')||null}:supplier?
        {name:field('name'),type:field('type'),status:field('status'),is_contractor:section==='contractors'||data.has('contractor')} : {name:field('name'),kind:field('kind')}
      const query=row?db.from(table).update(values).eq('garden_id',garden).eq('id',row.id):db.from(table).insert({...values,garden_id:garden})
      const {error}=await query.select('id').single()
      if(error)throw error
      form.reset();setRevision(n=>n+1)
    }catch(e){setError(registryError(e))}finally{setBusy(false)}
  }
  return <section className="space-y-3">
    <h3 className="font-semibold">{directorySections[section]}</h3>
    {error&&<p role="alert">{error} <button type="button" className="underline" onClick={()=>setRevision(n=>n+1)}>Riprova</button></p>}
    {!ready&&!error&&<p role="status">Caricamento…</p>}
    {ready&&(!id?<><ul className="divide-y">{rows.map(item=><li key={item.id} className="py-2"><Link className="underline" href={href(section+':'+item.id)}>{item.name}</Link>{item.kind&&' · '+estateKinds[item.kind]}</li>)}</ul>
      {!rows.length&&<p>Nessuna scheda presente.</p>}</>:<Link className="underline" href={href(section)}>Torna all’elenco</Link>)}
    {ready&&id&&!row&&<p>Scheda non disponibile.</p>}
    {ready&&row&&<div className="space-y-2 border-t pt-3">
      <h4 className="font-semibold">{row.name}</h4>
      {section==='farm_profiles'&&<NotebookFarmProfile key={'profile:'+row.id} id={row.id} readOnly={readOnly} onSaved={()=>setRevision(n=>n+1)}/>}
      {section==='farm_parcels'&&<p>Superficie · {row.area_ha} ha</p>}
      {row.estate_id&&<Link className="underline" href={href('farm_estates:'+row.estate_id)}>{related.find(r=>r.id===row.estate_id)?.name||'Apri podere'}</Link>}
      {section==='farm_estates'&&<div><p>{estateKinds[row.kind??'podere']}</p>Unità produttive<ul>{related.filter(r=>r.estate_id===id).map(r=><li key={r.id}><Link className="underline" href={href('farm_parcels:'+r.id)}>{r.name}</Link></li>)}</ul>
        <Link className="underline" href={href('farm_parcels')}>Gestisci le unità del podere</Link></div>}
      {supplier&&<p>{supplierTypes[row.type??'']} · {statuses[row.status??'']}{row.is_contractor&&' · Contoterzista'}</p>}
      <RecordDocuments key={'documents:'+row.id} {...{garden,year,readOnly}} target={recordTarget(section,row)}/>
    </div>}
    {ready&&(!id||row)&&resource&&<FarmResources key={id||section} kind={section as 'farm_operators'|'farm_equipment'} recordId={id} onSaved={()=>setRevision(n=>n+1)} createOnly={!id} disabled={readOnly}/>}
    {ready&&!readOnly&&(!id||row)&&(section==='farm_profiles'||section==='farm_parcels')&&<Link className="inline-block underline" href={settings(section==='farm_profiles'?row?.id:row?.farm_id)}>Gestisci azienda e appezzamenti</Link>}
    {ready&&!readOnly&&(!id||row)&&(section==='farm_estates'||supplier||(row&&section==='farm_parcels'))&&
      <form key={id||section} onSubmit={e=>{e.preventDefault();void save(e.currentTarget)}}><fieldset disabled={busy} className="grid gap-3 rounded-lg border p-3 text-sm sm:grid-cols-2">
        {section==='farm_parcels'?<label>Isola aziendale / Podere / Lotto<select name="estate" defaultValue={row?.estate_id??''} className={control}><option value="">Nessuna assegnazione</option>
          {related.map(r=><option key={r.id} value={r.id}>{r.name}{r.kind&&' · '+estateKinds[r.kind]}</option>)}</select></label>:
          <label>{row?'Nome':'Nuova scheda · Nome'}<input name="name" className={control} required maxLength={200} defaultValue={row?.name}/></label>}
        {section==='farm_estates'&&<label>Tipologia<select name="kind" className={control} defaultValue={row?.kind??'podere'} required>
          {Object.entries(estateKinds).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></label>}
        {supplier&&<>
          <label>Tipo di fornitura<select name="type" className={control} defaultValue={row?.type??(section==='contractors'?'SERVICE':'')} required>
            <option value="">Seleziona tipo</option>{Object.entries(supplierTypes).map(([k,n])=><option value={k} key={k}>{n}</option>)}</select></label>
          <label>Qualifica del fornitore<select name="status" className={control} defaultValue={row?.status??''} required>
            <option value="">Seleziona qualifica</option>{Object.entries(statuses).map(([k,n])=><option value={k} key={k}>{n}</option>)}</select></label>
          {section!=='contractors'&&<label><input type="checkbox" name="contractor" defaultChecked={row?.is_contractor}/> Svolge lavori in conto terzi</label>}
        </>}
        <button className={secondary}>{row?'Salva modifiche':'Crea scheda'}</button>
      </fieldset></form>}
  </section>
}
