'use client'

import { useState } from 'react'
import { useAuth } from '@/packages/core/hooks/useAuth'
import { inspectBrowserArchives,reconcileBrowserItem,type RecoveryResult } from '@/services/notebookBrowserRecovery'
import { planClient } from './PlanList'
import { primary,secondary } from './FarmProfileForm'

const outcomes:Record<string,string>={ready:'Trasferibile o già presente',conflict:'Conflitto da verificare',quarantine:'In quarantena',verified:'Riletto e verificato'}

export function NotebookBrowserRecovery({garden,stockEnabled}:{garden:string;stockEnabled:boolean}){
  const {user}=useAuth()
  return user?<Recovery stockEnabled={stockEnabled} key={user.id+garden} garden={garden} user={user.id}/>:null
}

function Recovery({garden,user,stockEnabled}:{garden:string;user:string;stockEnabled:boolean}){
  const [rows,setRows]=useState<RecoveryResult[]>([])
  const [message,setMessage]=useState('')
  const [inspected,setInspected]=useState(false)
  const [category,setCategory]=useState('materiali')
  const [busy,setBusy]=useState(false)
  async function run(apply:boolean){
    setBusy(true);setMessage('')
    try{
      if(!apply){
        setInspected(false);setRows([])
        const preview=await inspectBrowserArchives(planClient(),user,garden,localStorage)
        setRows(preview);setInspected(true)
        setMessage(preview.length?'Copia protetta salvata. Controlla gli esiti prima del trasferimento.':'Nessuna registrazione locale per questo account e orto.')
      }else{
        const results:RecoveryResult[]=[]
        for(const row of rows) results.push(await reconcileBrowserItem(planClient(),row,true))
        setRows(results)
        setMessage('Trasferimento verificato. Le righe in conflitto o quarantena restano nella copia originale.')
      }
    }catch(cause){setMessage(cause instanceof Error?cause.message:'Recupero interrotto. Ripeti la verifica.')}
    finally{setBusy(false)}
  }
  return <details className="mb-4 rounded-xl border p-4 text-sm">
    <summary className="cursor-pointer font-semibold">Recupera i registri di questo browser</summary>
    <p className="my-2">La verifica salva una copia privata con checksum e simula il trasferimento per l’orto selezionato. Eseguila da ciascuna postazione di origine.</p>
    <button className={secondary} disabled={busy} onClick={()=>void run(false)}>Verifica dati locali</button>
    {!!rows.length&&<ul className="my-2 max-h-60 overflow-auto">{rows.map(row=><li key={row.snapshot+':'+row.position}>
      {row.kind} · {row.source??('Riga '+(row.position+1))} · {outcomes[row.outcome]??row.outcome}
    </li>)}</ul>}
    {!!rows.length&&<button className={primary} disabled={busy} onClick={()=>void run(true)}>Conferma trasferimento</button>}
    {inspected&&stockEnabled&&<fieldset disabled={busy} className="my-3 space-y-2">
      <legend>Attivazione del magazzino condiviso</legend>
      <label>Categoria <select value={category} onChange={e=>setCategory(e.target.value)}>
        {['materiali','sementi','piantine','fertilizzanti'].map(k=><option key={k}>{k}</option>)}
      </select></label>
      <p>Conferma dopo aver verificato i saldi e trasferito i registri da tutte le postazioni di origine.</p>
      <button className={secondary} disabled={rows.some(r=>r.kind===category&&r.outcome!=='verified')} onClick={async()=>{
        setBusy(true)
        try{
          const {error}=await planClient().rpc('activate_notebook_stock',{p_garden:garden,p_kind:category})
          if(error)throw Error()
          setMessage('Magazzino '+category+' attivato.')
        }catch{setMessage('Attivazione non confermata. Verifica le copie e le giacenze della categoria.')}
        finally{setBusy(false)}
      }}>Conferma saldi e attiva</button>
    </fieldset>}
    <p role="status">{busy?'Verifica in corso…':message}</p>
  </details>
}
