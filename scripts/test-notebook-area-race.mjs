// Seeded, disposable local Supabase only.
import assert from 'node:assert/strict'
import {randomUUID as uid} from 'node:crypto'
import {createClient} from '@supabase/supabase-js'
const api=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
assert.equal(api.hostname,'127.0.0.1')
const admin=createClient(api.origin,process.env.SUPABASE_SERVICE_ROLE_KEY)
const db=createClient(api.origin,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
async function ok(query) { const {data,error}=await query;assert.equal(error,null);return data }
const {user}=await ok(db.auth.signInWithPassword({email:'qdc1@example.invalid',password:process.env.NOTEBOOK_TEST_PASSWORD}))
const garden=uid(), plot=uid()
await ok(admin.from('gardens').insert({id:garden,user_id:user.id,name:'Prova quote simultanee'}))
await ok(admin.from('farm_parcels').insert({id:plot,garden_id:garden,farm_id:user.id,name:'Campo',source:'manual',area_ha:1}))
const rows=await ok(db.from('treatment_register').insert([uid(),uid()].map(id=>({
  id,garden_id:garden,user_id:user.id,treatment_date:'2026-03-01',product_name:'Prova quote',crop_name:'Mais',
  parcel_id:plot,production_unit_ids:[plot],area_treated:6000,dosage:1,dosage_unit:'L'
}))).select('id'))
const assign=async (id,workCode)=>{
  const {seq}=await ok(admin.from('notebook_history').select('seq').eq('source_id',id).order('seq',{ascending:false}).limit(1).single())
  return db.rpc('save_notebook_detail',{p_garden:garden,p_table:'treatment_register',p_id:id,p_expected:seq,
    p_request:uid(),p_reason:'Verifica porzione',p_detail:{workCode,fraction:'Zona sud'}})
}
const res=await Promise.all(rows.map(({id})=>assign(id,'QUOTA-1')))
if(res.every(r=>r.error)) console.error(res.map(r=>r.error.message))
assert.equal(res.filter(r=>!r.error).length,1)
const rejected=res.findIndex(r=>r.error)
assert.match(res[rejected].error.message,/superficie/i)
await ok(assign(rows[rejected].id,'ALTRO-LAVORO'))
console.log('PASS T05b · 2 × 6000 m² su 10000, rifiuto della seconda quota e accettazione su altro lavoro')
