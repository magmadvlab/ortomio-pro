export type RainLog={
 garden_id:string; log_date:string; precipitation_mm:number|null; data_source:string|null
 weather_conditions?:string|null; raw_data?:{provider?:string;forecastSnapshots?:unknown}|null
}
const mm=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null
export function rainWindow(rows:RainLog[],garden:string,today:string){
  const byDay=new Map<string,RainLog|null>()
  for(const row of rows){
    if(row.garden_id!==garden||row.weather_conditions==='fallback_synthetic')continue
    byDay.set(row.log_date,byDay.has(row.log_date)?null:row)
  }
  const snapshots=byDay.get(today)?.raw_data?.forecastSnapshots
  return Array.from({length:37},(_,i)=>{
    const date=new Date(Date.parse(today+'T00:00:00Z')+(i-30)*86400000).toISOString().slice(0,10)
    const log=byDay.get(date)
    const source=log?.raw_data?.provider||log?.data_source
    const historic=date<today
    const forecast=Array.isArray(snapshots)?snapshots.filter(s=>s?.source==='open_meteo_forecast'&&s.forecastDate===date&&s.generatedFromDate===today):[]
    const recorded=source==='open_meteo_archive'||source==='sensor'||source==='manual'
    if(historic){
      const value=recorded?mm(log?.precipitation_mm):null
      return {date,mm:value,source:source||'',kind:value!==null?'Storico':source==='open_meteo_forecast'?'Solo previsione pregressa':'Storico mancante'}
    }
    return {date,mm:forecast.length===1?mm(forecast[0].precipitationMm):null,source:forecast.length===1?'open_meteo_forecast':'',kind:'Previsione'}
  })
}


export type PlotRain={day:string;kind:'archive'|'forecast';mm:number;latitude:number;longitude:number;issued:string}
export async function collectRain(today:string,lat:number,lon:number,request=fetch){
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)throw Error('Coordinate non valide')
 const days=rainWindow([],'',today)
 const results=await Promise.allSettled((['archive','forecast'] as const).map(async kind=>{
   const from=kind==='archive'?days[0].date:today,to=kind==='archive'?days[29].date:days[36].date
   const url=new URL(kind==='archive'?'https://archive-api.open-meteo.com/v1/archive':'https://api.open-meteo.com/v1/forecast')
   url.search=new URLSearchParams({latitude:String(lat),longitude:String(lon),start_date:from,end_date:to,timezone:'Europe/Rome',daily:'precipitation_sum'}).toString()
   const response=await request(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)})
   if(!response.ok)throw Error('provider')
   const {daily,daily_units}=await response.json()
   const times:unknown[]=daily.time
   if(daily_units?.precipitation_sum!=='mm'||!Array.isArray(times)||new Set(times).size!==times.length||!Array.isArray(daily.precipitation_sum)||times.length!==daily.precipitation_sum.length)throw Error('serie')
   return times.flatMap((day,i)=>{
     const value=mm(daily.precipitation_sum[i])
     return typeof day==='string'&&day>=from&&day<=to&&days.some(d=>d.date===day)&&value!==null&&value<=3000?[{day,kind,mm:value}]:[]
   })
 }))
 return results.flatMap(r=>r.status==='fulfilled'?r.value:[])
}
export function plotWindow(rows:PlotRain[],today:string){
 return rainWindow([],'',today).map(d=>{
   const past=d.date<today
   const r=rows.find(v=>v.day===d.date&&(past?v.kind==='archive':v.kind==='forecast'&&v.issued===today))
   return {...d,mm:r?.mm??null,source:r?'Open-Meteo · '+r.latitude+', '+r.longitude:'',kind:past?(r?'Archivio modellato':'Storico mancante'):'Previsione'}
 })
}
