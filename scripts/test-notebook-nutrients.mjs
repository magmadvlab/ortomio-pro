import assert from 'node:assert/strict'
import {unzipSync} from 'fflate'
import {randomUUID} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {createClient} from '@supabase/supabase-js'

const api=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
const app=new URL(process.env.NOTEBOOK_TEST_ORIGIN??'http://127.0.0.1:54830')
for(const url of [api,app])assert.equal(url.hostname,'127.0.0.1')
const db=createClient(api.origin,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
const admin=createClient(api.origin,process.env.SUPABASE_SERVICE_ROLE_KEY)
const owner='00000000-0000-4000-8000-000000000001'
const garden=randomUUID(), plot=randomUUID()
const ok=async query=>{const {data,error}=await query;assert.equal(error,null);return data}
const auth=await ok(db.auth.signInWithPassword({email:'qdc1@example.invalid',password:'isolated-test-only-2027!'}))
assert.equal(auth.user.id,owner)
await ok(admin.from('gardens').insert({id:garden,user_id:owner,name:'Prova NPK '+garden.slice(0,8)}))
await ok(admin.from('farm_parcels').insert({id:plot,garden_id:garden,farm_id:owner,name:'Campo NPK',area_ha:1,source:'manual'}))
const cycles=[randomUUID(),randomUUID()]
await ok(admin.from('notebook_production_cycles').insert(cycles.map((id,i)=>({
  id,garden_id:garden,parcel_id:plot,campaign:2025,cultivated_ha:0.5,
  fields:{name:'Ciclo '+i,crop:'Orzo',start:'2025-01-01',end:'2025-12-31'},
}))))
const stock=[randomUUID(),randomUUID()]
await ok(admin.from('fertilizer_inventory').insert(stock.map((id,i)=>({
  id,garden_id:garden,user_id:owner,product_id:id,fertilizer_name:'Prodotto '+i,fertilizer_type:'mineral',
  quantity:50,quantity_unit:'kg',purchase_date:'2025-01-01',nitrogen_n:i?20:10,phosphorus_p:i?10:5,potassium_k:i?0:20,
}))))
await ok(db.rpc('activate_notebook_stock',{p_garden:garden,p_kind:'fertilizzanti'}))
const op=randomUUID()
const input={gardenId:garden,operationId:op,date:'2025-05-01',productionUnitIds:[plot],operatorIds:[],equipmentIds:[],
  effectiveAreaSqm:5000,applicationMethod:'manual',products:stock.map((id,i)=>({
    inventoryId:id,movementId:i?randomUUID():op,quantity:i?10:40,unit:'kg',
  }))}
const send=()=>ok(db.rpc('register_notebook_fertilization',{p_input:input}))
assert.deepEqual(await send(),await send())
const movements=await ok(db.from('fertilizer_application_logs').select('area_applied').eq('garden_id',garden))
assert.equal(movements.length,2)
assert.equal(movements.reduce((total,row)=>total+Number(row.area_applied),0),5000)
await ok(admin.from('fertilizer_inventory').update({nitrogen_n:80}).in('id',stock))
async function pdf(profile){
  const params=new URLSearchParams({dataset:'campaign_notebook',garden_id:garden,from:'2025-01-01',to:'2025-12-31'})
  if(profile){params.set('profile',profile);for(const id of cycles)params.append('cycle',id)}
  const path=profile==='zip'?'/api/export/zip?garden_id='+garden:'/api/export/pdf?'+params
  const response=await fetch(new URL(path,app),{headers:{cookie:'sb-access-token='+auth.session.access_token}})
  assert.equal(response.status,200)
  const bytes=Buffer.from(await response.arrayBuffer())
  return execFileSync('pdftotext',['-layout','-','-'],{input:profile==='zip'?unzipSync(bytes)['quaderno.pdf']:bytes,encoding:'utf8'}).replace(/\s+/g,' ')
}
for(const profile of ['', 'piemonte-sra24','lombardia','zip']){
  const content=await pdf(profile)
  assert.ok(content.includes('Apporti NPK per ettaro'),content)
  assert.equal(content.split('N 12 kg/ha · P 6 kg/ha · K 16 kg/ha').length-1,2,content)
  assert.ok(/5\.?000 m² di terreno concimato/.test(content),content)
}
await ok(db.from('notebook_settings').upsert({garden_id:garden,print_npk:false}))
for(const profile of ['', 'piemonte-sra24','lombardia','zip'])assert.doesNotMatch(await pdf(profile),/Apporti NPK per ettaro/)
await ok(db.from('notebook_settings').upsert({garden_id:garden,print_npk:true}))
const nextId=randomUUID()
const secondPass={...input,operationId:nextId,date:'2025-05-02',products:[{
  inventoryId:stock[0],movementId:nextId,quantity:10,unit:'kg',
}]}
await ok(db.rpc('register_notebook_fertilization',{p_input:secondPass}))
const partials=await pdf('')
assert.ok(partials.includes('Superficie unica non determinabile'),partials)
assert.match(partials,/Totale del periodo N n\.d\. · P n\.d\. · K n\.d\./)
assert.ok(partials.includes('N 16 kg/ha · P 1 kg/ha · K 4 kg/ha'),partials)
console.log('PASS PDF Quaderno, Piemonte, Lombardia e ZIP, due prodotti e due cicli sovrapposti, replay, titoli storici, preferenza e sovrapposizione incerta.')
