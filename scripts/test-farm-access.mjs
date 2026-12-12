import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
import {handleFieldAlerts} from '../supabase/functions/compute-field-alerts/handler.ts'
const url=process.env.NEXT_PUBLIC_SUPABASE_URL
assert.equal(url,'http://127.0.0.1:54541')
const anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const admin=createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY)
const ok=async query=>{const {data,error}=await query;assert.equal(error,null);return data}
const client=token=>createClient(url,anon,{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false}})
const login=async n=>ok(createClient(url,anon).auth.signInWithPassword({email:'qdc'+n+'@example.invalid',password:'isolated-test-only-2027!'}))
const owner=await login(1), other=await login(2)
const id=randomUUID(), now=new Date('2026-01-02T11:00:00Z')
const makeRequest=(token,method='POST')=>new Request(url+'/functions/v1/compute-field-alerts',{
  method,headers:token?{Authorization:'Bearer '+token}:{},body:JSON.stringify({gardenId:id})
})
await ok(admin.from('gardens').insert({id,user_id:owner.user.id,name:'Test avvisi '+id,coordinates:{latitude:0,longitude:10}}))
const row=randomUUID()
await ok(admin.from('field_rows').insert({id:row,garden_id:id,name:'Test',row_number:1,length_meters:10}))
await ok(admin.from('garden_plants').insert({garden_id:id,field_row_id:row,plant_name:'Pomodoro',plant_code:'P1',position_in_row:1,expected_harvest_date:'2026-01-02'}))
const dates=Array.from({length:10},(_,i)=>new Date(now.getTime()+(i-7)*86400000).toISOString().slice(0,10))
let calls=0
const forecast=async()=>{calls++;return {daily:{time:dates,precipitation_sum:[1,0,0,0,0,0,0,220,220,220],
  et0_fao_evapotranspiration:Array(10).fill(4),temperature_2m_max:[45,45,45,45,45,45,45,21,21,21]}}}
const load=async (weather=forecast)=>{
  const response=await handleFieldAlerts(makeRequest(owner.session.access_token),client,weather,now)
  assert.equal(response.status,200)
  return (await response.json()).alerts
}
assert.equal((await handleFieldAlerts(makeRequest(null,'OPTIONS'),client,forecast,now)).status,204)
for(const [token,status] of [[null,401],[anon,401],[other.session.access_token,404]]){
  assert.equal((await handleFieldAlerts(makeRequest(token),client,forecast,now)).status,status)
}
assert.equal(calls,0)
const alerts=await load()
assert.equal(alerts.length,5,JSON.stringify(alerts))
assert.equal(alerts.find(a=>a.category==='water').meta.deficit,27)
assert.equal(alerts.find(a=>a.category==='heat').severity,'ok')
assert.equal(alerts.find(a=>a.category==='harvest').severity,'warning')
assert.equal(alerts.find(a=>a.category==='harvest').meta.daysUntilHarvest,0)
const partial=await load(async()=>{throw Error('offline')})
assert.deepEqual(partial.map(a=>a.category).sort(),['harvest','treatment'])
const incomplete=await load(async()=>{const w=await forecast();w.daily.precipitation_sum[0]=null;return w})
assert.deepEqual(incomplete.map(a=>a.category).sort(),['harvest','heat','treatment'])
await ok(admin.from('gardens').update({user_id:other.user.id}).eq('id',id))
assert.equal((await handleFieldAlerts(makeRequest(owner.session.access_token),client,forecast,now)).status,404)
console.log('PASS sessione, proprietà, revoca, ET0, periodi distinti, giorno corrente, meteo assente o parziale')
