'use client'
import {useEffect,useState} from 'react'
import {RefreshCw} from 'lucide-react'
import {useGarden} from '@/packages/core/hooks/useGarden'
import {getSupabaseClient} from '@/config/supabase'
import {getFieldAlerts} from '@/services/fieldAlertService'
import type {FieldAlert} from '@/types/fieldAlerts'
import {fieldOverview} from './fieldOverview'
import {FieldFilters,matchesFilter,type FieldFilter} from './FieldFilters'
import {AlertPriorityList} from './AlertPriorityList'

const endpoint=process.env.NEXT_PUBLIC_SUPABASE_URL
export function FarmCommandCenter(){
  const {gardens,loading,error,refreshGardens,activeGarden}=useGarden()
  const [alerts,setAlerts]=useState<FieldAlert[]>([])
  const [checking,setChecking]=useState(true)
  const [filter,setFilter]=useState<FieldFilter>('all')
  const [now,setNow]=useState(()=>Date.now())
  useEffect(()=>{
    if(loading || error)return
    let cancelled=false
    setChecking(true)
    async function read(){
      const session=await getSupabaseClient()?.auth.getSession()
      const token=session?.data.session?.access_token
      if(cancelled || !token || !endpoint)return []
      const groups=await Promise.all(gardens.map(g=>getFieldAlerts(g.id,endpoint+'/functions/v1',token)))
      return groups.flat()
    }
    void read().catch(()=>[]).then(results=>{
      if(cancelled)return
      setAlerts(results)
      setNow(Date.now())
      setChecking(false)
    })
    return ()=>{cancelled=true}
  },[gardens,loading,error])
  useEffect(()=>{
    const timer=setInterval(()=>setNow(Date.now()),30000)
    return ()=>clearInterval(timer)
  },[])
  const rows=fieldOverview(gardens,alerts,now)
  const visible=rows.filter(row=>matchesFilter(row,filter))
  const busy=loading||(!error && checking)
  return <section aria-label="Controlli sui terreni" className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <FieldFilters rows={busy||error?[]:rows} value={filter} onChange={setFilter}/>
      <button disabled={busy} onClick={()=>{void refreshGardens()}}
        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 disabled:opacity-60">
        <RefreshCw size={16} className={busy?'animate-spin':''}/> Aggiorna</button>
    </div>
    {busy?<p role="status">Controllo dei terreni in corso…</p>:
      error?<p role="alert">Impossibile caricare i terreni. Riprova con Aggiorna.</p>:
      !gardens.length?<p>Nessun terreno configurato. Apri Terreni per aggiungerne uno.</p>:
      !visible.length?<p role="status">Nessun terreno con questo filtro. Seleziona Tutti per tornare alla panoramica.</p>:
      <AlertPriorityList rows={visible} activeId={activeGarden?.id}/>}
  </section>
}
