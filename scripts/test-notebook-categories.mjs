// Isolated local stack, synthetic accounts from seed-notebook-browser.mjs.
import {createClient} from '@supabase/supabase-js'
import {randomUUID as uid} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const api=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
const app=new URL(process.env.NOTEBOOK_TEST_ORIGIN)
for(const url of [api,app])assert.equal(url.hostname,'127.0.0.1')
const db=createClient(api.origin,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
const admin=createClient(api.origin,process.env.SUPABASE_SERVICE_ROLE_KEY)
const ok=async query=>{const {data,error}=await query;assert.equal(error,null);return data}
const {user,session}=await ok(db.auth.signInWithPassword({email:'qdc1@example.invalid',password:process.env.NOTEBOOK_TEST_PASSWORD}))
const garden=uid(), plot=uid()
assert.equal(user.id,'00000000-0000-4000-8000-000000000001')
await ok(admin.from('gardens').insert({id:garden,user_id:user.id,name:'Prova locale categorie'}))
await ok(admin.from('farm_parcels').insert({id:plot,garden_id:garden,farm_id:user.id,name:'Est',area_ha:1,source:'manual'}))
const labels={pest_control:'Controllo parassiti',disease_control:'Controllo malattie',weed_control:'Controllo infestanti',growth_regulation:'Regolazione crescita'}
const products=Object.keys(labels).map((reason,i)=>({id:uid(),garden_id:garden,user_id:user.id,treatment_date:i?'2026-01-03':'2025-12-29',
  production_unit_ids:[plot],crop_name:'Prova',reason,product_name:'Test'+i,active_ingredient:'Simulazione A, Simulazione B',
  target_pest:'Bersaglio'+i,registration_number:'012768',area_treated:200,dosage:0.004,dosage_unit:'l_per_ha',bbch_stage:0}))
const saved=await ok(db.from('treatment_register').insert(products).select('id,reason,target_pest'))
for(const p of products)assert.equal(saved.find(t=>t.id===p.id&&t.reason===p.reason)?.target_pest,p.target_pest)
for(const fmt of ['json','csv','pdf']){
  const res=await fetch(app.origin+'/api/export/'+fmt+'?'+new URLSearchParams({dataset:'phyto_register_eu',garden_id:garden,
    from:'2025-12-20',to:'2026-01-31',schema:'v2'}),{headers:{Authorization:'Bearer '+session.access_token}})
  assert.equal(res.status,200)
  const bytes=Buffer.from(await res.arrayBuffer())
  const text=(fmt==='pdf'?execFileSync('pdftotext',['-','-'],{input:bytes,encoding:'utf8'}):bytes.toString()).replace(/\s+/g,' ')
  for(const p of products){
    if(fmt==='json'){
      const row=JSON.parse(bytes.toString()).rows.find(r=>r.sourceId===p.id)
      assert.deepEqual([row.reason,row.targetPest,row.registrationNumber,row.bbch],[p.reason,p.target_pest,'012768',0])
    }else{
      assert.ok(text.includes(p.target_pest),fmt+' '+p.target_pest)
      assert.ok(text.includes(labels[p.reason]) || (fmt==='csv' && text.includes(p.reason)),fmt+' '+p.reason)
    }
  }
  console.log('PASS',fmt,'quattro categorie e quattro avversità tra 2025 e 2026')
}
