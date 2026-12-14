'use client'
import {useCallback,useState} from 'react'
import {PlanList,planClient} from './PlanList'
import {rainWindow,plotWindow,collectRain} from '@/services/notebookRain'
import {saveLedger} from '@/services/notebookLedger'
export function NotebookRain({garden,today,parcel}:{garden:string;today:string;parcel:string}){
 const [revision,setRevision]=useState(0)
 const [status,setStatus]=useState('')
 const [busy,setBusy]=useState(false)
 const load=useCallback(async()=>{
   if(parcel){
     const days=rainWindow([],garden,today)
     const {data,error}=await planClient().from('notebook_plot_rain').select('day,issued,mm,kind,latitude,longitude')
       .eq('garden_id',garden).eq('parcel_id',parcel).gte('day',days[0].date).lte('day',days[36].date)
       .or('kind.eq.archive,issued.eq.'+today)
     if(error)throw error
     return plotWindow(data??[],today)
   }
   const {data,error}=await planClient().from('daily_weather_log')
     .select('garden_id,log_date,precipitation_mm,weather_conditions,data_source,raw_data')
     .eq('garden_id',garden).gte('log_date',rainWindow([],garden,today)[0].date).lte('log_date',today)
   if(error)throw error
   return rainWindow(data||[],garden,today)
 },[garden,today,parcel])
 return <details className="mb-4 rounded-xl border p-4 text-sm">
   <summary className="cursor-pointer font-semibold">{parcel?'Piogge della particella':'Piogge dell’orto'} · ultimi 30 giorni e previsioni</summary>
   {parcel&&<form className="grid gap-2" onSubmit={async e=>{
     e.preventDefault()
     const form=new FormData(e.currentTarget)
     const lat=Number(form.get('lat')),lon=Number(form.get('lon'))
     setBusy(true);setStatus('')
     try{
       const rows=await collectRain(today,lat,lon)
       if(!rows.length)throw Error()
       const {data,error}=await planClient().rpc('save_plot_rain',{p_garden:garden,p_plot:parcel,p_day:today,p_lat:lat,p_lon:lon,p_rows:rows})
       if(error)throw error
       setStatus(data+' nuovi valori su '+rows.length+' disponibili di 37. I valori già presenti restano invariati.')
       setRevision(n=>n+1)
     }catch{setStatus('Aggiornamento non disponibile. Riprova più tardi.')}
     finally{setBusy(false)}
   }}>
    <p>Indica un punto dell’appezzamento. Il pulsante invia le coordinate a Open-Meteo. I dati storici sono stime da modello, non misure in campo.</p>
    <label>Latitudine <input required type="number" step="any" min="-90" max="90" name="lat"/></label>
    <label>Longitudine <input required type="number" step="any" min="-180" max="180" name="lon"/></label>
    <button className="underline" disabled={busy}>Recupera giorni mancanti e previsioni</button>
    <p role="status">{status}</p>
   </form>}
   <PlanList key={revision} title={parcel?'Open-Meteo · particella selezionata':'Dati dal diario meteo'} load={load}>{rows=>{
     const measured=rows.filter(r=>r.kind==='Storico'||r.kind==='Archivio modellato')
     return <div>
       <p>Somma dei giorni disponibili · {measured.length?measured.reduce((n,r)=>n+(r.mm??0),0).toLocaleString('it-IT')+' mm':'—'} ({measured.length}/30). Le previsioni non entrano nel totale. {parcel?'Posizione indicata per la particella.':'La posizione è quella dell’orto.'}</p>
       <button className="my-2 underline" onClick={()=>saveLedger('piogge-'+(parcel||garden)+'-'+today,[['Data','Tipo','mm','Fonte'],...rows.map(r=>[r.date,r.kind,r.mm,r.source])])}>Scarica CSV</button>
       <ul>{rows.map(r=><li key={r.date}>{r.date} · {r.kind} · {r.mm===null?'dato assente':r.mm+' mm'} {r.source}</li>)}</ul>
     </div>
   }}</PlanList>
 </details>
}
