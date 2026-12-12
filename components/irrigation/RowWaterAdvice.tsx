'use client'
import {netWater} from '@/services/seasonMemory'
import {SeasonMemory} from '@/components/quaderno/SeasonMemory'
import {useEffect,useState} from 'react'
import {getSupabaseClient} from '@/config/supabase'
import {useStorage} from '@/packages/core/hooks/useStorage'
import {lineFlow,localDay,positive,rowGeometry,waterPlan,formatAmount as fmt} from '@/services/rowAdvice'
import type {Garden,FieldRow} from '@/types'
import type {IrrigationSystem,IrrigationZone} from '@/types/irrigation'

const input='mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2'
function Advice({row,zone,garden,system}:{system?:IrrigationSystem;row:FieldRow;zone?:IrrigationZone;garden:Garden}){
  const geo=rowGeometry(row)
  const [area,setArea]=useState(String(geo.area||''))
  const [flow,setFlow]=useState('')
  const [velocity,setVelocity]=useState('')
  const [eff,setEff]=useState(String(zone?.efficiencyPercentage||100))
  const [manual,setManual]=useState('')
  const [rainPct,setRainPct]=useState('100')
  const [reserve,setReserve]=useState('')
  const [kc,setKc]=useState('1')
  const [source,setSource]=useState<{need?:number;et?:number;rain?:number;liters:number;label:string}>()
  const [minutes,setMinutes]=useState('')
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const [revision,setRevision]=useState(0)
  const config=row.irrigationLine
  const diameter=Number(config?.pipeDiameterMm??system?.pipeConfig?.diameterMm)
  useEffect(()=>{
    const refresh=()=>{setRevision(v=>v+1);setMinutes('')}
    window.addEventListener('irrigation-change',refresh)
    return ()=>window.removeEventListener('irrigation-change',refresh)
  },[])
  useEffect(()=>{
    let live=true
    const db=getSupabaseClient()
    if(!db)return
    setSource(undefined)
    const today=localDay()
    const yesterday=new Date(Date.parse(today)-86400000).toISOString().slice(0,10)
    async function read(){
      if(!db)return
      const [water,territorial]=await Promise.all([
        db.from('watering_logs').select('liters_applied,date,watered_at,field_row_id,zone_id')
          .eq('garden_id',garden.id).eq('completed',true).gte('date',yesterday).lte('date',today).limit(501),
        db.from('notebook_operation_records').select('id').eq('garden_id',garden.id)
          .eq('operation','Irrigazioni').gte('occurred_on',yesterday).lte('occurred_on',today).limit(1)
      ])
      if(water.error||water.data.length>500||territorial.error)throw Error()
      const dedicated=zone?.rowIds?.length===1&&zone.rowIds[0]===row.id
      const events=water.data.filter(r=>r.field_row_id===row.id||
        (!r.field_row_id&&dedicated&&r.zone_id===zone?.id))
      const uncertain=water.data.some(r=>!r.field_row_id&&!events.includes(r)&&
        (!r.zone_id||!zone||r.zone_id===zone.id))
      if(uncertain||territorial.data.length)return {liters:0,label:'Irrigazione territoriale senza quota certa per questa fila. Verifica le superfici e indica i millimetri residui.'}
      if(events.some(r=>r.liters_applied==null||Number(r.liters_applied)<0))throw Error()
      const liters=events.reduce((sum,r)=>sum+Number(r.liters_applied),0)
      if(zone){
        const req=await db.from('water_requirements').select('irrigation_need_mm,created_at')
          .eq('zone_id',zone.id).eq('calculation_date',today).order('created_at',{ascending:false}).limit(1).maybeSingle()
        if(req.data?.irrigation_need_mm!=null){
          const since=Date.parse(req.data.created_at)
          if(!Number.isFinite(since))throw Error()
          const applied=events.filter(r=>Date.parse(r.watered_at)>=since)
          return {need:Number(req.data.irrigation_need_mm),liters:applied.reduce((n,r)=>n+Number(r.liters_applied),0),label:'Fabbisogno della zona calcolato oggi'}
        }
      }
      const weather=await db.from('daily_weather_log').select('eto_mm,precipitation_mm').eq('garden_id',garden.id)
        .eq('log_date',yesterday).maybeSingle()
      let et=weather.data?.eto_mm,rain=weather.data?.precipitation_mm
      const c=garden.coordinates
      if((et==null||rain==null)&&c&&Number.isFinite(c.latitude)&&Number.isFinite(c.longitude)){
        const url=new URL('https://api.open-meteo.com/v1/forecast')
        url.search=new URLSearchParams({latitude:String(c.latitude),longitude:String(c.longitude),start_date:yesterday,
          end_date:yesterday,daily:'et0_fao_evapotranspiration,precipitation_sum',timezone:'Europe/Rome'}).toString()
        const res=await fetch(url,{signal:AbortSignal.timeout(8000)})
        if(!res.ok)throw Error()
        const {daily}=await res.json()
        if(daily?.time?.[0]!==yesterday)throw Error()
        et=daily.et0_fao_evapotranspiration[0];rain=daily.precipitation_sum[0]
      }
      if(!Number.isFinite(et)||!Number.isFinite(rain)||et<0||rain<0)throw Error()
      return {et:Number(et),rain:Number(rain),liters,label:'Bilancio di ieri · ET₀ '+fmt(et)+' mm · pioggia '+fmt(rain)+' mm'}
    }
    void read().then(value=>{if(live)setSource(value)}).catch(()=>{if(live)setSource({label:'Bilancio non disponibile. Indica il fabbisogno residuo in mm.',liters:0})})
    return ()=>{live=false}
  },[row.id,garden,zone,revision])
  const need=manual!==''?Number(manual):source?.need??(source?.et!=null&&positive(+kc)?netWater({et:source.et,kc:+kc,rain:Number(source.rain),rainPct:rainPct===''?NaN:+rainPct,reserve:+reserve}):NaN)
  const rate=lineFlow(row,zone,+flow,+velocity,system)
  const paid=manual!==''?0:source?.liters??0
  const plan=waterPlan(+area,need,+eff,paid,rate?.lph??0,geo.count)
  const duration=minutes!==''?Number(minutes):plan?.minutes??0
  async function start(){
    const db=getSupabaseClient()
    if(!rate||!plan||!db||busy)return
    setBusy(true)
    try{
      const {error}=await db.from('row_irrigation_reminders').insert({id:crypto.randomUUID(),garden_id:garden.id,field_row_id:row.id,
        planned_minutes:duration,flow_lph:rate.lph,target_liters:plan.target,
        basis:[rate.source,manual!==''?'Fabbisogno residuo indicato':source?.label,area+' m²',source?.et!=null&&!manual?'Kc '+kc+' · pioggia efficace '+rainPct+'% · riserva mm '+(reserve||'ignota'):'',fmt(need)+' mm',eff+'%'].join(' · ')})
      if(error)throw error
      setMessage('Timer avviato. Avvia e ferma tu l’impianto. Alla scadenza conferma i minuti effettivi.')
      window.dispatchEvent(new Event('irrigation-change'))
    }catch{setMessage('Verifica se il timer è già attivo e controlla la connessione. Nessuna irrigazione registrata.')}
    finally{setBusy(false)}
  }
  return <div className="space-y-3 text-sm" onChange={()=>{setMessage('')}}>
    <p>{row.cultivar} · {geo.length} m {diameter>0 && '· Ø '+diameter+' mm'} {geo.count>0 && '· '+geo.count+' piante '+(row.plantCount?'dichiarate':'stimate dal sesto')}</p>
    <p>{source?.label??'Caricamento del bilancio…'}</p>
    <div className="grid gap-3 sm:grid-cols-3">
      <label>Superficie irrigata (m²)<input className={input} type="number" min="0" value={area} onChange={e=>{setArea(e.target.value);setMinutes('')}}/></label>
      {source?.et!=null&&<label>Coefficiente colturale Kc<input className={input} type="number" min="0" step="0.01" value={kc} onChange={e=>{setKc(e.target.value);setMinutes('')}}/></label>}
      {source?.et!=null&&manual===''&&<>
        <label>Pioggia efficace (%)<input className={input} type="number" min="0" max="100" value={rainPct} onChange={e=>{setRainPct(e.target.value);setMinutes('')}}/></label>
        <label>Riserva disponibile prima del bilancio (mm)<input className={input} type="number" min="0" step="any" placeholder="Ignorata se ignota" value={reserve} onChange={e=>{setReserve(e.target.value);setMinutes('')}}/></label>
      </>}
      <label>Efficienza (%)<input className={input} type="number" min="1" max="100" value={eff} onChange={e=>{setEff(e.target.value);setMinutes('')}}/></label>
      <label>Fabbisogno residuo manuale (mm)<input type="number" className={input} min="0" step="0.1" value={manual} placeholder="Automatico" onChange={e=>{setManual(e.target.value);setMinutes('')}}/></label>
      <label>Portata del filare (L/h)<input type="number" className={input} min="0" value={flow} placeholder={rate?fmt(rate.lph):'Da misurare'} onChange={e=>{setFlow(e.target.value);setMinutes('')}}/></label>
      {diameter>0&&<label>Velocità nel tubo (m/s)<input className={input} type="number" min="0" step="0.01" value={velocity} onChange={e=>{setVelocity(e.target.value);setMinutes('')}}/></label>}
    </div>
    <p className="text-slate-600">Verifica superficie, efficienza e apporti territoriali. Una riserva già comprensiva delle irrigazioni del periodo le conterebbe due volte. Kc 1 indica la coltura di riferimento, 100% esclude le perdite. Il bilancio di ieri considera la quota efficace della pioggia e sottrae i litri del filare di ieri e oggi. Il valore manuale sostituisce il bilancio.</p>
    <p>{rate?rate.source+' · '+fmt(rate.lph)+' L/h':'Manca la portata. Misura i litri erogati in un minuto e moltiplica per 60. Il solo diametro non basta.'}</p>
    {plan&&<div className="rounded-xl bg-sky-50 p-4">
      <strong className="text-base">{plan.target>0?'Stima '+fmt(plan.target)+' L'+(plan.minutes?' · irriga per circa '+plan.minutes+' min':''):'Nessuna integrazione proposta'}</strong>
      {paid>0&&<p>Già considerati {fmt(paid)} L sul filare.</p>}
      {plan.perPlant!=null&&<p>Media prevista {fmt(plan.perPlant)} L per pianta.</p>}
      {plan.target>0&&rate&&<div className="mt-3 flex flex-wrap items-end gap-3">
        <label>Durata timer (min)<input className={input} type="number" min="1" max="1440" value={minutes||String(plan.minutes)} onChange={e=>setMinutes(e.target.value)}/></label>
        <button className="rounded-lg bg-sky-900 px-4 py-2 text-white disabled:opacity-50" onClick={start}
          disabled={busy||!Number.isInteger(duration)||duration<1||duration>1440}>Avvia timer</button>
      </div>}
    </div>}
    <p>Il timer non comanda valvole. Con l’app chiusa troverai la richiesta di conferma al prossimo accesso.</p>
    {message&&<p role="status">{message}</p>}
  </div>
}
export function RowWaterAdvice({garden,zones,systems}:{systems:IrrigationSystem[];garden:Garden;zones:IrrigationZone[]}){
  const {storageProvider}=useStorage()
  const [rows,setRows]=useState<FieldRow[]>([])
  const [id,setId]=useState('')
  const [zoneId,setZoneId]=useState('')
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    let live=true
    storageProvider.getFieldRows(garden.id).then(list=>{if(live)setRows(list.filter(r=>r.isActive!==false && r.gardenId===garden.id))})
      .catch(()=>{if(live)setFailed(true)})
    return ()=>{live=false}
  },[storageProvider,garden.id])
  const row=rows.find(r=>r.id===id)
  const dedicated=systems.filter(s=>s.gardenId===garden.id&&s.isActive!==false&&!s.bedIds?.length&&
    s.rowIds?.length===1&&s.rowIds[0]===id&&(!zoneId||!s.zoneId||s.zoneId===zoneId))
  const system=dedicated.length===1?dedicated[0]:undefined
  const options=zones.filter(z=>z.gardenId===garden.id)
  const zone=options.find(z=>z.id===zoneId)
  return <section className="mb-5 space-y-3 rounded-xl border bg-white p-4 text-slate-900">
    <h2 className="font-semibold">Quanto irrigare per filare</h2>
    {rows.length?<label className="block">Filare da irrigare<select className={input} value={id} onChange={e=>{setId(e.target.value);setZoneId(options.find(z=>z.rowIds?.includes(e.target.value))?.id??'')}}>
      <option value="">Scegli un filare</option>{rows.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>:
      <p>{failed?'Filari non disponibili.':'Configura un filare in Terreni per stimare litri e durata.'}</p>}
    {row&&options.length>0&&<label className="block">Zona irrigua di riferimento<select className={input} value={zoneId} onChange={e=>setZoneId(e.target.value)}>
      <option value="">Stima da meteo</option>{options.map(z=><option key={z.id} value={z.id}>{z.name}</option>)}</select></label>}
      {row&&<SeasonMemory garden={garden.id} row={row.id}/>}
    {row&&<Advice system={system} key={row.id+zoneId+(system?.id??'')} garden={garden} row={row} zone={zone}/>}
  </section>
}
