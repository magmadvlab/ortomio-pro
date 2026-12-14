'use client'
import {useState} from 'react'
import {planClient} from './PlanList'
import {calendarDate} from '@/services/qdcaCompliance'

import {profiles,reviewDossier,type Evidence} from '@/services/notebookDossierReview'
import {saveLedger} from '@/services/notebookLedger'

export function NotebookAdvanced({garden,year}:{garden:string;year:number}){
  const [rows,setRows]=useState<Evidence[]>()
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const [at,setAt]=useState(()=>calendarDate(new Date().toISOString()))
  return <details className="mb-4 rounded-xl border p-4 text-sm">
    <summary className="cursor-pointer font-semibold">PRO Avanzato · verifica del fascicolo aziendale</summary>
    <p className="my-2">Tutti i documenti correnti dell’orto nella campagna {year}, anche senza collegamento. Il controllo segnala lacune documentali, senza attestare certificazioni.</p>
    <button className="rounded border px-3 py-2" disabled={busy} onClick={async()=>{
      setBusy(true);setRows(undefined);setMessage('')
      try{
        const {data,error}=await planClient().rpc('notebook_advanced_dossier',{p_garden:garden,p_campaign:year})
        if(error)throw error
        if(!Array.isArray(data))setMessage('Modulo non attivo o permesso insufficiente. Il fascicolo ordinario rimane disponibile.')
        else setRows(data)
      }catch{setMessage('Verifica non disponibile. Riprova.')}
      finally{setBusy(false)}
    }}>{busy?'Verifica in corso…':'Rileggi e verifica il fascicolo'}</button>
    <p role="status">{message}</p>
    {rows&&<div className="mt-3 space-y-2">
      <label>Verifica alla data <input className="rounded border p-1" type="date" value={at} onChange={e=>setAt(e.target.value)}/></label>
      <form className="grid gap-2" onSubmit={async e=>{
        e.preventDefault()
        const values=new FormData(e.currentTarget)
        const field=(k:string)=>String(values.get(k)??'')
        setBusy(true);setMessage('')
        try{
          const {data,error}=await planClient().rpc('notebook_advanced_dossier',{p_garden:garden,p_campaign:year})
          if(error||!Array.isArray(data)){setRows(undefined);setMessage('Verifica permessi e attivazione.');return}
          setRows(data)
          const {m,checks}=reviewDossier(field('model'),data,year,at,field('region'),field('crop'),field('plot').trim())
          saveLedger('riscontro-documentale.csv',[
            ['Orto','Particella','Data','Campagna','Regione','Coltura','Profilo','Fonte','Versione','Voce','Categoria','Riferimento','Esito documentale','Documenti'],
            ...checks.map(r=>[garden,field('plot'),at,year,m.regione,m.coltura,m.profilo,m.fonte,m.versione,r.voce,r.categoria,r.riferimento,r.esito,r.ids])
          ])
          setMessage(checks.map(r=>r.voce+' · '+r.esito).join(' / '))
        }catch{setMessage('Controlla il modello JSON, il periodo, la regione, la coltura e l’identificativo della particella.')}
        finally{setBusy(false)}
      }}>
        <p>Confronto documentale facoltativo. Usa un modello datato del tecnico per uno dei profili {profiles.join(', ')}. I valori iniziali sono un esempio da completare.</p>
        <label>Regione <input required name="region" className="border"/></label>
        <label>Coltura <input required name="crop" className="border"/></label>
        <label>ID particella <input required name="plot" className="border"/></label>
        <label>Modello JSON<textarea required maxLength={250000} name="model" rows={8} className="w-full border" defaultValue={JSON.stringify({profilo:'BIO',fonte:'',versione:'',regione:'',coltura:'',campagna:year,dal:'',al:'',requisiti:[{voce:'',categoria:'',riferimento:''}]},null,2)}/></label>
        <button disabled={busy} className="rounded border p-2">Confronta e scarica CSV</button>
      </form>
      <p>{rows.length} documenti · {rows.filter(r=>!r.links).length} senza collegamenti</p>
      <ul>{rows.map(r=><li key={r.id} className="border-t py-2">{r.category} · {r.title} · {r.reference||'Riferimento mancante'} · {r.links} collegamenti · {
        !at?'Scegli una data':r.until&&at>r.until?'Scaduto':r.from&&at<r.from?'Non ancora valido':
        !r.until||!r.from?'Periodo incompleto':'Data compresa nel periodo dichiarato'}</li>)}</ul>
    </div>}
  </details>
}
