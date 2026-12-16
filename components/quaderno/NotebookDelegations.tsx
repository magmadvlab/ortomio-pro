'use client'
import {useEffect,useState} from 'react'
import {getSupabaseClient} from '@/config/supabase'
import type { CampaignPeriod } from '@/services/notebookCampaign'
import {control,secondary} from './FarmProfileForm'

type Grant={id:string;garden_id:string;owner_id:string;recipient:string;period_from:string;period_to:string;expires_on:string}

export function NotebookDelegations({user,garden,period}:{user:string;garden?:string;period:CampaignPeriod}){
  const [open,setOpen]=useState(false)
  const [rows,setRows]=useState<Grant[]>([])
  const [revision,reload]=useState(0)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  useEffect(()=>{
    if(!open)return
    let current=true
    const db=getSupabaseClient()
    async function read(){
      if(!db)throw Error()
      const grants:Grant[]=[]
      for(;;){
        const {data,error}=await db.from('notebook_export_grants').select('*').eq('revoked',false)
          .order('id').range(grants.length,grants.length+99)
        if(error||!data)throw Error()
        grants.push(...data)
        if(data.length<100)break
      }
      if(current)setRows(grants)
    }
    read().catch(()=>{if(current){setRows([]);setMessage('Elenco deleghe non disponibile. Riapri per riprovare.')}})
    return ()=>{current=false}
  },[open,revision])
  async function change(values?:FormData,id?:string){
    const db=getSupabaseClient()
    if(!db||busy)return
    setBusy(true)
    try{
      const result=id?await db.from('notebook_export_grants').update({revoked:true}).eq('id',id).select('id').single():
        await db.from('notebook_export_grants').insert({garden_id:garden,recipient:String(values?.get('recipient')).trim(),
          period_from:period.from,period_to:period.to,expires_on:values?.get('expires')}).select('id').single()
      if(result.error||!result.data)throw Error()
      setMessage(id?'Accesso revocato. Le copie già scaricate restano al destinatario.':'Accesso concesso.')
      reload(n=>n+1)
    }catch{setMessage('Modifica non confermata. Controlla identificativo, scadenza e permessi.')}
    finally{setBusy(false)}
  }
  return <details onToggle={e=>setOpen(e.currentTarget.open)} className="rounded border p-3 text-sm">
    <summary className="cursor-pointer">Deleghe per l’esportazione del Quaderno</summary>
    {open&&<>
      <p className="my-2 break-all">Il tuo identificativo utente è {user}</p>
      {garden&&<form className="space-y-2" onSubmit={event=>{event.preventDefault();void change(new FormData(event.currentTarget))}}>
        <p>Consenti il download del JSON esteso di questo orto dal {period.from} al {period.to}, inclusi dati personali, annullamenti,
          ispezioni e indice degli allegati. Gli originali rimangono privati. Verifica prima la delega scritta quando richiesta.</p>
        <label>ID utente del delegato<input required name="recipient" className={control}/></label>
        <label>Ultimo giorno di accesso (entro 365 giorni)<input required type="date" name="expires" className={control}/></label>
        <label className="block"><input type="checkbox" required/> Ho verificato il destinatario e autorizzo l’esportazione.</label>
        <button className={secondary} disabled={busy}>Concedi accesso in sola lettura</button>
      </form>}
      {rows.filter(g=>g.owner_id===user).map(g=><div key={g.id} className="my-2 break-all">
        Orto {g.garden_id} · {g.period_from} – {g.period_to} · destinatario {g.recipient} · scadenza {g.expires_on}
        <button type="button" disabled={busy} className={secondary} onClick={()=>change(undefined,g.id)}>Revoca</button>
      </div>)}
      <p role="status">{message}</p>
      {rows.some(g=>g.recipient===user)&&<form action="/api/quaderno/delegated" method="get">
        <p>Seleziona fino a 20 orti dello stesso titolare e periodo. Lo ZIP copre solo la selezione. Se un accesso manca, il download viene rifiutato.</p>
        {rows.filter(g=>g.recipient===user).map(g=><label key={g.id} className="block break-all">
          <input type="checkbox" name="grant" value={g.id}/> Orto {g.garden_id} · titolare {g.owner_id} · {g.period_from} – {g.period_to} · scadenza {g.expires_on}
        </label>)}
        <button className={secondary}>Scarica ZIP degli orti autorizzati</button>
      </form>}
    </>}
  </details>
}
