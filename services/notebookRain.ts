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
