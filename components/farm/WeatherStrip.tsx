'use client'
import {useEffect,useState} from 'react'

export function WeatherStrip({lat,lon}:{lat:number;lon:number}){
  const [open,setOpen]=useState(false)
  const [report,setReport]=useState('')
  useEffect(()=>{
    if(!open)return
    const controller=new AbortController()
    const params=new URLSearchParams({latitude:String(lat),longitude:String(lon),
      daily:'temperature_2m_max,precipitation_probability_max,windspeed_10m_max,sunshine_duration',
      timezone:'Europe/Rome',forecast_days:'1'})
    fetch('https://api.open-meteo.com/v1/forecast?'+params,{signal:controller.signal})
      .then(async r=>{
        if(!r.ok)throw Error()
        const {daily:d}=await r.json()
        const values=[d.temperature_2m_max[0],d.precipitation_probability_max[0],d.windspeed_10m_max[0],d.sunshine_duration[0]]
        if(!values.every(Number.isFinite))throw Error()
        if(!controller.signal.aborted)setReport('Massima '+values[0]+' °C · Probabilità di pioggia '+values[1]+'% · Vento '+values[2]+' km/h · Sole '+(values[3]/3600).toFixed(1)+' h')
      }).catch(()=>{if(!controller.signal.aborted)setReport('Previsioni non disponibili.')})
    return ()=>controller.abort()
  },[open,lat,lon])
  return <details onToggle={e=>{setOpen(e.currentTarget.open);setReport('')}} className="border-t border-slate-100 px-4 py-3 text-sm sm:px-6">
    <summary className="cursor-pointer font-medium text-emerald-900">Meteo di oggi per questo terreno</summary>
    <p role="status" className="mt-2">{report||'Caricamento meteo…'}</p>
  </details>
}
