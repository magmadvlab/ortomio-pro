'use client'
import {useCallback} from 'react'
import {PlanList,planClient} from './PlanList'
import {rainWindow} from '@/services/notebookRain'
import {saveLedger} from '@/services/notebookLedger'
export function NotebookRain({garden,today}:{garden:string;today:string}){
 const load=useCallback(async()=>{
   const {data,error}=await planClient().from('daily_weather_log')
     .select('garden_id,log_date,precipitation_mm,weather_conditions,data_source,raw_data')
     .eq('garden_id',garden).gte('log_date',rainWindow([],garden,today)[0].date).lte('log_date',today)
   if(error)throw error
   return rainWindow(data||[],garden,today)
 },[garden,today])
 return <details className="mb-4 rounded-xl border p-4 text-sm">
   <summary className="cursor-pointer font-semibold">Piogge dell’orto · ultimi 30 giorni e previsioni</summary>
   <PlanList title="Dati dal diario meteo" load={load}>{rows=>{
     const measured=rows.filter(r=>r.kind==='Storico')
     return <div>
       <p>Somma dei giorni disponibili · {measured.length?measured.reduce((n,r)=>n+(r.mm??0),0).toLocaleString('it-IT')+' mm':'—'} ({measured.length}/30). Le previsioni non entrano nel totale. La posizione è quella dell’orto.</p>
       <button className="my-2 underline" onClick={()=>saveLedger('piogge-'+today,[['Data','Tipo','mm','Fonte'],...rows.map(r=>[r.date,r.kind,r.mm,r.source])])}>Scarica CSV</button>
       <ul>{rows.map(r=><li key={r.date}>{r.date} · {r.kind} · {r.mm===null?'dato assente':r.mm+' mm'} {r.source}</li>)}</ul>
     </div>
   }}</PlanList>
 </details>
}
