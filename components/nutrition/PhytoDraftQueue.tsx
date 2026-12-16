'use client'

import React, {useCallback, useEffect, useRef, useState} from 'react'
import {readDrafts,removeDraft,writeDraft,type PhytoDraft} from '@/services/phytoDrafts'
import {getSupabaseClient} from '@/config/supabase'
import {advancedNutritionService} from '@/services/advancedNutritionService'
import {verifyCycleCoverage} from '@/services/productionCycleStorage'
import type {NutritionTreatment} from '@/types/nutrition'

type Props={
  scope:string
  userId:string
  garden:string
  resume:(draft:PhytoDraft)=>void
  execute:(plan:NutritionTreatment)=>Promise<void>
  confirmed:(row:{dosage?:unknown;register_warnings?:string[]})=>void
  ready:boolean
  startNew?:()=>void
}

export function PhytoDraftQueue({scope,userId,garden,resume,execute,ready,confirmed,startNew}:Props){
  const [list,setList]=useState<PhytoDraft[]>([])
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const [reviewLaunch,setReviewLaunch]=useState(false)
  const [conflict,setConflict]=useState<{draft:PhytoDraft;remote:unknown}>()
  const sending=useRef(false)
  const mounted=useRef(true)

  const refresh=useCallback(async ()=>{
    const drafts=await readDrafts(scope)
    setList(drafts)
    return drafts
  },[scope])

  useEffect(()=>{
    let current=true
    if(!startNew){
      setReviewLaunch(false)
      return
    }
    void readDrafts(scope).then(drafts=>{
      if(!current)return
      if(drafts.some(d=>d.payload))setReviewLaunch(true)
      else startNew()
    }).catch(()=>{
      if(!current)return
      setMessage('Impossibile verificare gli invii su questo dispositivo. Controlla il registro prima di proseguire.')
      setReviewLaunch(true)
    })
    return ()=>{current=false}
  },[scope,startNew])

  async function verifySession(){
    const db=getSupabaseClient()
    if(!db || (await db.auth.getUser()).data.user?.id!==userId || !mounted.current)
      throw Error('Accedi di nuovo con lo stesso account per inviare.')
    return db
  }

  async function replay(d:PhytoDraft){
    if (!d.payload || d.scope!==scope || d.payload.gardenId!==garden) return
    const db=await verifySession()
    const {data:previous,error}=await db.from('nutrition_treatments').select('*').eq('garden_id',garden).eq('id',d.id).maybeSingle()
    if(error) throw Error('Verifica del salvataggio non riuscita. Riprova.')
    const p=d.payload
    if(!previous && (!p.useType || p.useType==='superfici'))
      await verifyCycleCoverage(userId,garden,p.productionUnitIds??[],p.actualApplicationDate!,p.eppoCode)
    if(!mounted.current)return
    try {
      const plan=await advancedNutritionService.createNutritionTreatment(p,d.id,userId)
      if(!mounted.current)return
      if(plan.status==='cancelled') throw Error('Il piano risulta annullato.')
      await verifySession()
      await execute(plan)
      await verifySession()
      const {data:receipt,error:receiptError}=await db.from('treatment_register')
        .select('*')
        .eq('user_id',userId).eq('garden_id',garden).eq('planner_execution_id',d.id).maybeSingle()
      if(receiptError || !receipt?.id || receipt.voided_at || receipt.treatment_date!==p.actualApplicationDate ||
        (p.catalogRegistrationNumber && String(receipt.registration_number??'').padStart(6,'0')!==p.catalogRegistrationNumber)){
        throw Error('Ricevuta del registro assente o diversa dalla bozza. Verifica prima di riprovare.')
      }
      confirmed(receipt)
      await removeDraft(d)
      setConflict(undefined)
    } catch(error) {
      if(previous)setConflict({draft:d,remote:previous})
      throw error
    }
  }

  async function sync(){
    if(sending.current || !ready || !navigator.onLine)return
    sending.current=true
    setBusy(true)
    setMessage('')
    try {
      const errors:string[]=[]
      for(const draft of await refresh()) {
        if(!mounted.current)break
        try {await replay(draft)}
        catch(e){errors.push((draft.form.productName||draft.id)+' · '+(e instanceof Error?e.message:'Invio non riuscito.'))}
      }
      setMessage(errors.join(' '))
      await refresh()
    } catch {setMessage('Archivio locale non disponibile. Riprova senza cancellare i dati del browser.')}
    finally {sending.current=false;setBusy(false)}
  }

  // Read the latest callbacks without restarting the queue after its own loadData().
  const latest=useRef(sync)
  useEffect(()=>{latest.current=sync})
  useEffect(()=>{
    mounted.current=true
    const retry=()=>void latest.current()
    void refresh().catch(()=>setMessage('Archivio locale non disponibile.'))
    retry()
    window.addEventListener('online',retry)
    return ()=>{mounted.current=false;window.removeEventListener('online',retry)}
  // The parent remounts this queue for every change of account, garden or modal.
  },[ready,refresh])

  async function edit(d:PhytoDraft){
    try {
      if(!d.payload){resume(d);return}
      const db=await verifySession()
      const {data,error}=await db.from('nutrition_treatments').select('*').eq('garden_id',garden).eq('id',d.id).maybeSingle()
      if(error)throw Error('Impossibile verificare il piano. Riprova.')
      if(data){
        setConflict({draft:d,remote:data})
        throw Error('Piano già presente. Verifica le differenze nel piano e nel registro prima di proseguire.')
      }
      resume(await writeDraft({...d,payload:undefined}))
    } catch(e){setMessage(e instanceof Error?e.message:'Riapertura non riuscita.')}
  }

  if(!list.length && !message && !startNew)return null
  return <aside className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
    {startNew && !reviewLaunch && <p role="status">Controllo degli invii precedenti…</p>}
    {startNew && reviewLaunch && <div className="space-y-2">
      <p className="font-semibold">Verifica gli invii precedenti prima di registrare un altro trattamento.</p>
      <p>Se si tratta dello stesso lavoro, controlla la ricevuta nel Quaderno o riprova l’invio dalla coda.</p>
      <button type="button" className="font-semibold underline" disabled={busy}
        onClick={()=>{if(!sending.current)startNew()}}>Inizia un trattamento diverso</button>
    </div>}
    {list.length>0 && <>
      <p role="status">Salvato su questo dispositivo · {list.length} {list.length===1?'lavoro da completare':'lavori da completare'} · {list.filter(d=>d.payload).length} in attesa di invio.</p>
      <p>Riapri il piano con la rete disponibile. Cancellando i dati del browser perderai le bozze.</p>
      {list.map(d=><div key={d.id} className="flex flex-wrap gap-3">
        <span>{d.form.productName||'Bozza'} · {new Date(d.updated!).toLocaleString('it-IT')}</span>
        <button disabled={busy} className="underline" onClick={()=>void edit(d)}>Riprendi</button>
        {!d.payload && <button disabled={busy} className="underline" onClick={async()=>{
          if(!confirm('Eliminare questa bozza locale non inviata?'))return
          try {await removeDraft(d);await refresh()} catch {setMessage('Bozza cambiata. Ricarica il piano.')}
        }}>Elimina bozza</button>}
      </div>)}
      <button disabled={busy||!ready} onClick={()=>void sync()} className="font-semibold underline">{busy?'Verifica in corso…':'Riprova invio'}</button>
    </>}
    {message && <p role="alert">{message}</p>}
    {conflict && <details><summary>Confronta bozza e piano salvato</summary>
      <pre className="max-h-64 overflow-auto">{JSON.stringify({bozza:conflict.draft.payload,piano:conflict.remote},null,2)}</pre>
    </details>}
  </aside>
}
