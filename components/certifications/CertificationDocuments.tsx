'use client'

import {useCallback, useEffect, useState} from 'react'
import {planClient} from '@/components/quaderno/PlanList'
import {control, primary, secondary} from '@/components/quaderno/FarmProfileForm'

type Evidence = {id:string;title:string;valid_from:string;valid_until:string;supersedes:string|null;campaign:number;reason:string}
const names = {bio:'Biologico', globalgap:'GlobalG.A.P.', sqnpi:'SQNPI', grasp:'GRASP'}

export function CertificationDocuments({garden,scheme}:{garden:string;scheme:keyof typeof names}) {
  const [rows,setRows]=useState<Evidence[]>([])
  const [prior,setPrior]=useState<Evidence>()
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const reference='certification/'+scheme
  const endpoint='/api/quaderno/documents?garden='+garden
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(new Date())
  const load=useCallback(async()=>{
    const result=await planClient().from('notebook_documents')
      .select('id,title,valid_from,valid_until,supersedes,campaign,reason')
      .eq('garden_id',garden).eq('company_document',true).eq('reference',reference)
      .order('created_at',{ascending:false})
    if(result.error)throw result.error
    setRows(result.data)
  },[garden,reference])
  useEffect(()=>{load().catch(()=>setMessage('Archivio non disponibile. Ricarica la pagina.'))},[load])
  const replaced=new Set(rows.map(r=>r.supersedes))
  return <section className="mb-6 space-y-3 rounded-xl border bg-white p-4">
    <h3 className="text-lg font-semibold">Documenti · {names[scheme]}</h3>
    <p>Le date riguardano il documento caricato. Lo stato ufficiale va verificato presso l’ente emittente.</p>
    <ul className="divide-y">{rows.map(row=><li key={row.id} className="flex flex-wrap items-center gap-3 py-2">
      <a className="underline" href={endpoint+'&id='+row.id}>{row.title}</a>
      <span>{row.valid_from} – {row.valid_until}</span>
      <strong>{replaced.has(row.id)?'Sostituito':row.valid_until<today?'Scaduto':row.valid_from>today?'Futuro':'In corso'}</strong>
      {row.reason && <span>{row.reason}</span>}
      {!replaced.has(row.id)&&<button type="button" className={secondary} disabled={busy} onClick={()=>{setPrior(row);setMessage('')}}>Rinnova</button>}
    </li>)}</ul>
    <form key={prior?.id??'new'} className="flex flex-wrap items-end gap-3" onSubmit={async event=>{
      event.preventDefault()
      if(busy)return
      const form=event.currentTarget
      const data=new FormData(form)
      const start=String(data.get('valid_from'))
      const end=String(data.get('valid_until'))
      const file=data.get('file')
      if(!String(data.get('title')).trim() || start>end || (prior && end<=prior.valid_until))
        return setMessage('Controlla il titolo e le date. Il rinnovo deve estendere la scadenza.')
      if(!(file instanceof File)||!file.size||file.size>4194304||file.type!=='application/pdf')
        return setMessage('Scegli un PDF fino a 4 MB.')
      data.set('category','Altra prova')
      data.set('reference',reference)
      data.set('company_document','true')
      data.set('campaign',String(prior?.campaign??start.slice(0,4)))
      data.set('supersedes',prior?.id??'')
      data.set('reason',prior?'Rinnovo':'')
      setBusy(true)
      setMessage('')
      try{
        const response=await fetch(endpoint,{method:'POST',body:data})
        if(!response.ok)throw Error()
        form.reset()
        setPrior(undefined)
        await load()
        setMessage('Documento salvato.')
      }catch{setMessage('Salvataggio non confermato. Ricarica lo storico prima di riprovare.')}
      finally{setBusy(false)}
    }}>
      <label>Titolo documento<input className={control} name="title" defaultValue={prior?.title} maxLength={200} required/></label>
      <label>Valido dal<input className={control} name="valid_from" type="date" required/></label>
      <label>Scadenza documento<input className={control} name="valid_until" type="date" required/></label>
      <label>Allegato PDF<input className="block max-w-full" name="file" type="file" accept="application/pdf" required/></label>
      <button className={primary} disabled={busy}>{prior?'Salva rinnovo':'Salva documento'}</button>
      {prior&&<button type="button" disabled={busy} onClick={()=>setPrior(undefined)}>Annulla rinnovo</button>}
    </form>
    <p role="status">{message}</p>
  </section>
}
