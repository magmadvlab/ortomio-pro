import type {SupabaseClient} from 'https://esm.sh/@supabase/supabase-js@2'
import type {FieldAlert,WeatherData} from '../../../types/fieldAlerts.ts'
import {checkWaterAlert,checkHeatAlert,checkDiseaseAlert,checkTreatmentAlert,checkHarvestAlert} from '../../../services/fieldAlertCheckers.ts'
import {fetchWeatherForecast} from '../../../services/openMeteoService.ts'

const headers={
  'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type',
  'Cache-Control':'private, no-store'
}
function response(data:unknown,status=200){return Response.json(data,{headers,status})}

export async function handleFieldAlerts(request:Request,client:(token:string)=>SupabaseClient,
  forecast=fetchWeatherForecast, now=new Date()){
  if(request.method==='OPTIONS')return new Response(null,{headers,status:204})
  if(request.method!=='POST')return response({error:'method'},405)
  const token=request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  if(!token)return response({error:'unauthorized'},401)
  const body=await request.json().catch(()=>null)
  const gardenId=body?.gardenId
  if(typeof gardenId!=='string'|| !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(gardenId))
    return response({error:'invalid_garden'},400)
  try {
    const db=client(token)
    const {data:{user},error}=await db.auth.getUser(token)
    if(error||!user)return response({error:'unauthorized'},401)
    const garden=await db.from('gardens').select('coordinates').eq('id',gardenId).eq('user_id',user.id).maybeSingle()
    if(garden.error)return response({error:'unavailable'},503)
    if(!garden.data)return response({error:'not_found'},404)

    const coords=garden.data.coordinates
    const hasCoords=Number.isFinite(coords?.latitude)&&Math.abs(coords.latitude)<=90 &&
      Number.isFinite(coords?.longitude)&&Math.abs(coords.longitude)<=180
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(now)
    const day=new Date(today+'T00:00:00Z')
    const alerts:FieldAlert[]=[]
    const [weather,tasks,plans,water,plants]=await Promise.all([
      hasCoords?forecast(coords.latitude,coords.longitude).catch(()=>null):null,
      db.from('garden_tasks').select('next_due_date,scheduled_date,date').eq('garden_id',gardenId)
        .eq('task_type','Treatment').eq('completed',false).limit(501),
      db.from('nutrition_treatments').select('scheduled_date').eq('garden_id',gardenId)
        .eq('status','planned').neq('treatment_type','fertilization').order('scheduled_date').limit(1),
      db.from('watering_logs').select('watered_at').eq('garden_id',gardenId).eq('completed',true)
        .gt('liters_applied',0).lte('watered_at',now.toISOString()).order('watered_at',{ascending:false}).limit(1),
      db.from('garden_plants').select('expected_harvest_date').eq('garden_id',gardenId)
        .not('status','in','(dead,harvested)').not('expected_harvest_date','is',null).order('expected_harvest_date').limit(1)
    ])
    if(tasks.data && tasks.data.length<=500 && plans.data){
      const dates=[...tasks.data.map(t=>t.next_due_date??t.scheduled_date??t.date),...plans.data.map(t=>t.scheduled_date)]
      if(dates.every(d=>d && Number.isFinite(Date.parse(d))))
        alerts.push(checkTreatmentAlert(gardenId,dates.map(nextDueDate=>({nextDueDate})),day))
    }
    if(plants.data?.length)alerts.push(checkHarvestAlert(gardenId,plants.data.map(p=>({
      expectedHarvestDate:p.expected_harvest_date,harvested:false
    })),day))
    if(weather?.daily && Array.isArray(weather.daily.time)){
      const d=weather.daily
      const indices=(start:number,length:number)=>Array.from({length},(_,i)=>
        d.time.indexOf(new Date(day.getTime()+(start+i)*86400000).toISOString().slice(0,10)))
      const past=indices(-7,7)
      const future=indices(0,3)
      const values=(series:number[]|undefined,days:number[])=>days.map(i=>series?.[i])
      const valid=(v:unknown[]):v is number[]=>v.every(n=>typeof n==='number' && Number.isFinite(n) && n>=0)
      const rain=values(d.precipitation_sum,past)
      const et=values(d.et0_fao_evapotranspiration,past)
      const heat=values(d.temperature_2m_max,future)
      if(valid(rain)){
        const history:WeatherData={daily:{...d,precipitation_sum:rain}}
        alerts.push(checkDiseaseAlert(gardenId,history))
        if(water.data && valid(et)){
          history.daily.et0_fao_evapotranspiration=et
          alerts.push(checkWaterAlert(gardenId,water.data.map(w=>w.watered_at),history,now))
        }
      }
      if(heat.every(Number.isFinite))alerts.push(checkHeatAlert(gardenId,{daily:{...d,temperature_2m_max:heat as number[]}}))
    }
    return response({alerts,fromCache:false,computedAt:now.toISOString()})
  }catch{return response({error:'unavailable'},503)}
}
