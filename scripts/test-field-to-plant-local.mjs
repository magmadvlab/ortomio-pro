import {createClient} from '@supabase/supabase-js'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {SupabaseStorageProvider} from '../packages/storage-cloud/SupabaseStorageProvider'
import {PlantRowSyncService} from '../services/plantRowSyncService'
import {plantBalance} from '../services/plantBalance'
const url=process.env.NEXT_PUBLIC_SUPABASE_URL
assert.equal(url,'http://127.0.0.1:54541')
const ok=async query=>{const {data,error}=await query;assert.equal(error,null);return data}
async function provider(n){
  const client=createClient(url,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{persistSession:false}})
  const {user}=await ok(client.auth.signInWithPassword({email:'qdc'+n+'@example.invalid',password:'isolated-test-only-2027!'}))
  const storage=new SupabaseStorageProvider()
  storage.client=client
  return {storage,user,client}
}
const {user,storage}=await provider(1)
const admin=createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY)
const garden=randomUUID(),row=randomUUID(),water=randomUUID()
const plants=[randomUUID(),randomUUID(),randomUUID()]
await ok(admin.from('gardens').insert({id:garden,user_id:user.id,name:'Test ripartizione '+garden}))
await ok(admin.from('field_rows').insert({id:row,garden_id:garden,name:'Campo',row_number:1,length_meters:10}))
await ok(admin.from('garden_plants').insert(plants.map((id,i)=>({
  id,garden_id:garden,plant_code:'F'+i,plant_name:'Pomodoro',position_in_row:i+1,field_row_id:row
}))))
await ok(admin.from('watering_logs').insert({id:water,garden_id:garden,field_row_id:row,method:'Manual',
  date:'2026-12-11',watered_at:'2026-12-11T10:00:00Z',liters_applied:100,duration_minutes:30}))
const sync=()=>new PlantRowSyncService(storage).syncRowOperationToPlants('watering',water)
for(const result of await Promise.all([sync(),sync()]))assert.ok(result.success,result.errors.join(', '))
const again=await provider(1)
const other=await provider(2)
let sum=0
for(const plant of plants){
  const entries=await again.storage.getPlantOperations(plant,garden)
  assert.equal(entries.length,1)
  assert.equal(entries[0].fieldRowId,row)
  const {groups}=plantBalance(entries)
  assert.equal(groups[0].origin,'Stima')
  sum+=Math.round(groups[0].amount*1000)
  assert.deepEqual(await other.storage.getPlantOperations(plant,garden),[])
}
assert.equal(sum,100000)
console.log('PASS 100 L dopo replay concorrente, seconda sessione e isolamento del secondo utente')
const fertilizer=randomUUID(),treatment=randomUUID()
await ok(admin.from('fertilizer_application_logs').insert({id:fertilizer,user_id:user.id,garden_id:garden,field_row_id:row,
  application_date:'2026-12-11',fertilizer_name:'F1',dosage:10,dosage_unit:'kg',nitrogen_n:5}))
await ok(admin.from('treatment_register').insert({id:treatment,garden_id:garden,user_id:user.id,field_row_id:row,
  crop_name:'Pomodoro',treatment_date:'2026-12-11',product_name:'T1',dosage:2,dosage_unit:'l_per_ha',area_treated:5000}))
for (const [kind,id] of [['fertilizer',fertilizer],['treatment',treatment]]){
  const result=await new PlantRowSyncService(storage).syncRowOperationToPlants(kind,id)
  assert.ok(result.success,result.errors.join(', '))
}
const before=new Map()
let kg=0,litres=0,nitrogen=0
for(const id of plants){
  const entries=await again.storage.getPlantOperations(id,garden)
  assert.equal(entries.length,3)
  before.set(id,entries.map(e=>e.id).sort())
  const {groups,npk}=plantBalance(entries)
  kg+=Math.round(groups.find(g=>g.product==='F1').amount*1000)
  litres+=Math.round(groups.find(g=>g.product==='T1').amount*1000)
  nitrogen+=npk[0].kg
  assert.equal(npk[1].kg,null)
}
assert.equal(kg,10000)
assert.equal(litres,1000)
assert.ok(Math.abs(nitrogen-0.5)<1e-10)
console.log('PASS 10 kg, 0,5 kg N, 1 L di prodotto su 0,5 ha e fosforo non determinato')
await ok(again.client.rpc('revise_notebook_treatment',{p_id:treatment,p_patch:{dosage:4},p_void:false,
  p_reason:'Correzione dose locale',p_expected_revision:0}))
for (const id of plants) assert.equal(plantBalance(await again.storage.getPlantOperations(id,garden)).missing,1)
const revised=await new PlantRowSyncService(storage).syncRowOperationToPlants('treatment',treatment)
assert.ok(revised.success,revised.errors.join(', '))
let revisedTotal=0
for(const id of plants){
  const entries=await again.storage.getPlantOperations(id,garden)
  assert.equal(entries.length,3)
  assert.deepEqual(entries.map(e=>e.id).sort(),before.get(id))
  revisedTotal+=Math.round(plantBalance(entries).groups.find(g=>g.product==='T1').amount*1000)
}
assert.equal(revisedTotal,2000)
console.log('PASS rettifica senza duplicati')
await ok(again.client.rpc('revise_notebook_treatment',{p_id:treatment,p_patch:{},p_void:true,
  p_reason:'Annullamento prova locale',p_expected_revision:1}))
for (const id of plants) assert.equal((await again.storage.getPlantOperations(id,garden)).length,2)
console.log('PASS annullamento trattamento')
