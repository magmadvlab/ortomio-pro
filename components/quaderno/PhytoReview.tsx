'use client'

import { Shares } from './PhytoBatchFields'
import { useStorage } from '@/packages/core/hooks/useStorage'
import type { PhytoInventoryItemDB } from '@/types'
import type { PhytoShare } from '@/types/nutrition'
import { useState, useEffect } from 'react'
import { getSupabaseClient } from '@/config/supabase'
import { control, primary, secondary } from './FarmProfileForm'

type Share = {lot:string; code:string; quantity:number; unit:string; movement?:string}
type Review = {revision:number; actual:number[]; reason:string; reviewed_at:string}
type Detail = {
  registration:string; job?:string; revision:number; status:string; issue:string; shares:Share[]
  previous:number[]; reviews:Review[]; balances:Record<string,number>
}

export function PhytoReview({id,refresh}:{id:string;refresh:()=>void}) {
  const {storageProvider}=useStorage()
  const [lots,setLots]=useState<PhytoInventoryItemDB[]>([])
  const [sharesDraft,setSharesDraft]=useState<PhytoShare[]>([])
  const [detail,setDetail]=useState<Detail>()
  const [actual,setActual]=useState<string[]>([])
  const [reason,setReason]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const db=getSupabaseClient()
  async function load(action?:'retry'|'review'|'correct') {
    if(!db||busy)return
    setBusy(true);setError('')
    try {
      if(action==='correct'&&detail){
        const result=await db.rpc('correct_notebook_phyto_shares',{p_id:id,p_revision:detail.revision,p_previous:detail.shares,p_shares:sharesDraft,p_reason:reason})
        if(result.error)throw result.error
      }
      if(action==='retry'&&detail){
        const result=await db.rpc('post_notebook_phyto_job',{p_job:detail.job})
        if(result.error)throw result.error
      }
      if(action==='review'&&detail){
        const result=await db.rpc('review_notebook_phyto_use',{p_id:id,p_revision:detail.revision,p_actual:actual.map(Number),p_reason:reason})
        if(result.error)throw result.error
      }
      const [record,line,history]=await Promise.all([
        db.from('treatment_register').select('garden_id,registration_number,revision_no,inventory_id,inventory_used,inventory_unit,product_lot_code,phyto_job').eq('id',id).single(),
        db.from('notebook_phyto_lines').select('*').eq('treatment_id',id).maybeSingle(),
        db.from('notebook_phyto_reviews').select('revision,actual,reason,reviewed_at').eq('treatment_id',id).order('revision',{ascending:false})
      ])
      const r=record.data
      if(!r||line.error||history.error||(r.phyto_job&&!line.data))throw Error()
      const shares:Share[]=line.data?.shares??[{lot:r.inventory_id,code:r.product_lot_code,quantity:r.inventory_used,unit:r.inventory_unit}]
      const ids=shares.map(s=>s.lot).filter(Boolean)
      const balances:Record<string,number>={}
      if(ids.length){
        const lots=await db.from('phyto_inventory').select('id,quantity').in('id',ids)
        if(lots.error)throw lots.error
        for(const l of lots.data)balances[l.id]=l.quantity
      }
      const previous:number[]=history.data[0]?.actual??shares.map(s=>s.quantity)
      if(line.data?.status==='held'){
        setLots((await storageProvider.getPhytoInventory(r.garden_id)).filter(l=>l.garden_id===r.garden_id))
        setSharesDraft(shares.map(s=>({lot:s.lot||'',quantity:s.quantity||0})))
      }
      setDetail({registration:r.registration_number,job:r.phyto_job,revision:r.revision_no,status:line.data?.status??'posted',issue:line.data?.issue,
        shares,balances,previous,reviews:history.data})
      setActual(previous.map(String));setReason('')
      if(action)refresh()
    } catch {setError('Verifica non completata. Ricarica e controlla eventuali rettifiche, lotti e disponibilità.')}
    finally{setBusy(false)}
  }
  const reviewable=detail&&detail.status==='posted'&&detail.revision>0&&detail.reviews[0]?.revision!==detail.revision
  return <div className="space-y-2 rounded-lg border p-3">
    <button className={secondary} disabled={busy} type="button" onClick={()=>load()}>Verifica giacenza</button>
    {error&&<p role="alert">{error}</p>}
    {detail&&<>
      {detail.job&&<p className="break-all">Intervento {detail.job}</p>}
      <p role="status">{detail.status==='disabled'?'Magazzino disattivato alla registrazione':detail.status==='held'?'Scarichi sospesi per tutto il lavoro. '+detail.issue:'Scarico registrato'}</p>
      {detail.shares.map((s,i)=><div key={i} className="break-all">
        <p>{s.code||'Lotto da verificare'} · quota iniziale {s.quantity} {s.unit} · giacenza {detail.balances[s.lot]??'—'} {s.unit}</p>
        <p>Riferimento {s.movement||id}</p>
        {reviewable&&<label>Consumo reale ({s.unit})
          <input type="number" step="any" min={0} required className={control} value={actual[i]} onChange={e=>setActual(actual.map((v,n)=>n===i?e.target.value:v))}/>
          Variazione giacenza {actual[i]!==''?(detail.previous[i]-Number(actual[i])).toLocaleString('it-IT',{maximumFractionDigits:9}):'—'} {s.unit}
        </label>}
      </div>)}
      {detail.status==='held'&&<details><summary>Correggi quote sospese di questo prodotto</summary>
        <Shares lots={lots} registration={detail.registration} shares={sharesDraft} change={setSharesDraft}/>
        <label>Motivo<input className={control} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
        <button type="button" className={secondary} disabled={busy||!reason.trim()||!sharesDraft.length||sharesDraft.some(s=>!s.lot||!(s.quantity>0))}
          onClick={()=>load('correct')}>Salva quote senza scaricare</button>
      </details>}
      {detail.status==='held'&&<button type="button" className={primary} disabled={busy} onClick={()=>load('retry')}>Riprova tutti gli scarichi</button>}
      {reviewable&&<>
        <p>Per confermare il consumo lascia invariati i valori. Per stornarlo indica zero. Senza conferma il saldo resta invariato.</p>
        <label>Motivo della verifica<input className={control} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
        <button type="button" className={primary} disabled={busy||!reason.trim()||actual.some(v=>!v||!Number.isFinite(Number(v))||Number(v)<0)}
          onClick={()=>load('review')}>Conferma consumi e aggiorna giacenza</button>
      </>}
      {detail.reviews.map(r=><p key={r.revision}>Rev. {r.revision} · {new Date(r.reviewed_at).toLocaleString('it-IT')} · {r.reason} · {r.actual.map((v,i)=>v+' '+detail.shares[i].unit).join(', ')}</p>)}
    </>}
  </div>
}

type Pending={id:string;day:string;product:string;issue:string}
export function PhytoPending({garden,refresh}:{garden:string;refresh:()=>void}){
  const [rows,setRows]=useState<Pending[]>([])
  const [error,setError]=useState(false)
  useEffect(()=>{
    let active=true
    async function read(){
      const db=getSupabaseClient()
      if(!db)throw Error()
      const items:Pending[]=[]
      for(let offset=0;active;offset+=250){
        const {data,error}=await db.rpc('pending_notebook_phyto',{p_garden:garden}).range(offset,offset+249)
        if(error||!data)throw Error()
        items.push(...data)
        if(data.length<250)break
      }
      if(active)setRows(items)
    }
    void read().catch(()=>{if(active)setError(true)})
    return ()=>{active=false}
  },[garden])
  if(error)return <p role="alert">Verifiche di magazzino non disponibili. <button type="button" className={secondary} onClick={refresh}>Riprova</button></p>
  if(!rows.length)return null
  return <details className="my-4 rounded-lg border border-amber-200 p-3">
    <summary className="cursor-pointer">Scarichi fitosanitari da verificare · tutte le campagne ({rows.length})</summary>
    {rows.map(r=><div key={r.id} className="mt-2 text-sm"><b>{r.day} · {r.product}</b> · {r.issue}
      <PhytoReview id={r.id} refresh={refresh}/></div>)}
  </details>
}
