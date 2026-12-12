'use client'
import {useEffect,useState} from 'react'
import {getSupabaseClient} from '@/config/supabase'
import {useAuth} from '@/packages/core/hooks/useAuth'
import {useStorage} from '@/packages/core/hooks/useStorage'
import {autoSyncRowOperation} from '@/services/plantRowSyncService'
import {formatAmount} from '@/services/rowAdvice'

type Reminder={id:string;user_id:string;started_at:string;planned_minutes:number;flow_lph:number;
  field_rows:{name:string;plant_count:number;length_meters:number;plant_spacing_cm:number;plant_spacing:number};gardens:{name:string}}

function Prompt({item,now,done}:{item:Reminder;now:number;done:(message:string)=>void}){
  const {storageProvider}=useStorage()
  const [minutes,setMinutes]=useState(String(item.planned_minutes))
  const [busy,setBusy]=useState(false)
  const [failure,setFailure]=useState('')
  const remaining=Math.ceil((Date.parse(item.started_at)+item.planned_minutes*60000-now)/1000)
  async function answer(actual:number){
    const db=getSupabaseClient()
    if(!db||busy)return
    setBusy(true)
    try{
      const {data,error}=await db.rpc('confirm_row_irrigation',{p_id:item.id,p_minutes:actual})
      if(error)throw error
      if(!actual){done('Promemoria chiuso. Nessuna irrigazione registrata.');return}
      if(!data)throw Error()
      const row=item.field_rows
      const spacing=row?.plant_spacing_cm??row?.plant_spacing
      const plants=row?.plant_count||(spacing>0?Math.floor(row.length_meters*100/spacing):0)
      const message='Irrigazione registrata · '+actual+' min · '+formatAmount(Number((actual*item.flow_lph/60).toFixed(2)))+' L stimati.'+
        (plants>0?' Media stimata '+formatAmount(actual*item.flow_lph/60/plants)+' L per pianta.':'')
      try{
        const result=await autoSyncRowOperation(storageProvider,'watering',data)
        done(message+(result.success?' Quote stimate per '+result.plantsAffected+' piante.':' Quote individuali non disponibili. Verifica il censimento.'))
      }catch{done(message+' Quote individuali non aggiornate.')}
    }catch{setFailure('Conferma non verificata. Aggiorna la pagina e controlla lo storico prima di riprovare.')}
    finally{setBusy(false)}
  }
  useEffect(()=>{
    if(remaining===0)document.getElementById(item.id)?.scrollIntoView({block:'center'})
  },[remaining,item.id])
  return <section id={item.id} className="mx-auto my-2 max-w-5xl rounded-xl border border-sky-300 bg-sky-50 p-4 text-slate-900">
    <strong>{item.gardens?.name} · {item.field_rows?.name}</strong>
    <details open={remaining<=0 || undefined}>
      <summary className="cursor-pointer py-2 font-semibold">{remaining>0?
        'Promemoria irrigazione · '+Math.floor(remaining/60)+' min '+String(remaining%60).padStart(2,'0')+' s · Termina prima':
        'Tempo scaduto. Hai irrigato questo filare?'}</summary>
      <p className="text-sm">Il timer non ferma l’acqua. Durata proposta {item.planned_minutes} minuti.</p>
      <div className="mt-2 flex flex-wrap items-end gap-3">
        <label>Minuti effettivi<input type="number" className="block w-28 rounded border p-2" min="1" max="1440"
          value={minutes} onChange={e=>setMinutes(e.target.value)}/></label>
        <button className="rounded-lg bg-emerald-900 px-4 py-2 text-white disabled:opacity-50"
          disabled={busy||!Number.isInteger(+minutes)||+minutes<1||+minutes>1440} onClick={()=>answer(+minutes)}>Sì, registra irrigazione</button>
        <button disabled={busy} className="rounded-lg border border-slate-400 px-4 py-2" onClick={()=>answer(0)}>No, non ho irrigato</button>
      </div>
      {failure&&<p role="alert">{failure}</p>}
    </details>
  </section>
}

export function IrrigationReminders(){
  const {user}=useAuth()
  const [pending,setPending]=useState<Reminder[]>([])
  const [now,setNow]=useState(()=>Date.now())
  const [message,setMessage]=useState('')
  useEffect(()=>{
    const db=getSupabaseClient()
    if(!db||!user?.id)return
    setMessage('')
    setPending([])
    let version=0
    const load=async()=>{
      const seq=++version
      const {data,error}=await db.from('row_irrigation_reminders')
        .select('id,user_id,started_at,planned_minutes,flow_lph,field_rows(name,plant_count,length_meters,plant_spacing_cm,plant_spacing),gardens(name)')
        .eq('user_id',user.id).is('resolved_at',null).order('started_at')
      if(version!==seq)return
      if(!error)setPending(data as unknown as Reminder[])
      else if(!data)setMessage('Promemoria non disponibili. Verifica la connessione e controlla l’impianto.')
    }
    void load()
    const timer=setInterval(load,60000)
    window.addEventListener('irrigation-change',load)
    window.addEventListener('focus',load)
    return ()=>{version++;clearInterval(timer);window.removeEventListener('irrigation-change',load);window.removeEventListener('focus',load)}
  },[user?.id])
  useEffect(()=>{
    if(!pending.length)return
    setNow(Date.now())
    const t=setInterval(()=>setNow(Date.now()),1000)
    return ()=>clearInterval(t)
  },[pending])
  return <>
    {message&&<div role="status" className="mx-auto max-w-5xl bg-sky-50 p-3">{message} <button className="underline" onClick={()=>setMessage('')}>Chiudi</button></div>}
    {pending.filter(p=>p.user_id===user?.id).map(item=><Prompt key={item.id} item={item} now={now} done={text=>{
      setMessage(text)
      setPending(current=>current.filter(p=>p.id!==item.id))
      window.dispatchEvent(new Event('irrigation-change'))
    }}/>)}
  </>
}
