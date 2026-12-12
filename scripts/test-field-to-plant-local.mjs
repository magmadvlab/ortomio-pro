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
// Simulate a documented presence predating the synthetic operation, never infer it from today's census.
await ok(admin.from('season_presence').update({observed_at:'2025-11-10T12:00:00Z',planted:'2025-11-01'})
  .eq('garden_id',garden).in('entity',plants))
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

// Cross-year, mixed inventory and replay after a change of membership.
const orchard=randomUUID(), vineyard=randomUUID(), mixed=randomUUID(), water2=randomUUID()
const [tomato,apple,olive,vine]=Array.from({length:4},()=>randomUUID())
await ok(admin.from('field_rows').insert({id:mixed,garden_id:garden,name:'Prova mista',row_number:2,length_meters:10,plant_count:5}))
await ok(admin.from('orchard_configurations').insert({id:orchard,garden_id:garden,name:'Frutteto'}))
await ok(admin.from('vineyard_configurations').insert({id:vineyard,garden_id:garden,name:'Vigneto'}))
const base={garden_id:garden,field_row_id:mixed}
await ok(admin.from('garden_plants').insert({...base,id:tomato,plant_code:'F5',plant_name:'Pomodoro',position_in_row:1}))
await ok(admin.from('orchard_trees').insert([apple,olive].map((id,i)=>({...base,id,orchard_id:orchard,
  tree_number:i+1,variety:i?'Leccino':'Fuji',position_in_row:i+2}))))
await ok(admin.from('vineyard_vines').insert({...base,id:vine,vineyard_id:vineyard,vine_number:1,variety:'Sangiovese',position_in_row:4}))
// Simulate a documented presence predating the synthetic operation, never infer it from today's census.
await ok(admin.from('season_presence').update({observed_at:'2025-11-10T12:00:00Z',planted:'2025-11-01'})
  .eq('garden_id',garden).in('entity',[tomato,apple,olive,vine]))
await ok(admin.from('watering_logs').insert({...base,id:water2,method:'Manual',date:'2025-12-31',
  watered_at:'2025-12-31T12:00:00Z',liters_applied:80,duration_minutes:0,completed:true}))
const mixedSync=()=>new PlantRowSyncService(storage).syncRowOperationToPlants('watering',water2)
const snapshot=()=>ok(again.client.from('individual_plant_operations').select('id,plant_id,quantity,recorded_field_row_id')
  .eq('parent_operation_id',water2).order('id'))
assert.equal((await mixedSync()).success,false)
assert.deepEqual(await snapshot(),[])
await ok(admin.from('field_rows').update({plant_count:4}).eq('id',mixed))
const saved=await mixedSync()
assert.ok(saved.success,saved.errors.join(' '))
const baseline=await snapshot()
assert.equal(baseline.length,4)
for(const id of [tomato,apple,olive,vine]){
  assert.equal(baseline.find(r=>r.plant_id===id)?.quantity,20)
  assert.equal(plantBalance(await again.storage.getPlantOperations(id,garden),'2025-11-01','2026-10-31').groups[0].amount,20)
}
const metrics=await ok(again.client.rpc('field_operation_totals',{p_garden:garden,p_start:'2025-11-01',p_end:'2026-10-31'}))
assert.deepEqual(metrics.map(m=>[m.executions,m.total]),[[1,80]])
const mixedF=randomUUID(),mixedT=randomUUID()
await ok(admin.from('fertilizer_application_logs').insert({...base,id:mixedF,user_id:user.id,
  application_date:'2026-01-01',fertilizer_name:'F2',dosage:4,dosage_unit:'kg',nitrogen_n:5}))
await ok(admin.from('treatment_register').insert({...base,id:mixedT,user_id:user.id,
  crop_name:'Prova',treatment_date:'2026-01-02',product_name:'T2',dosage:2,dosage_unit:'l_per_ha',area_treated:5000}))
for (const [kind,id] of [['fertilizer',mixedF],['treatment',mixedT]]) {
  const operation=()=>new PlantRowSyncService(storage).syncRowOperationToPlants(kind,id)
  const first=await operation(),second=await operation()
  assert.equal(first.plantsAffected,4,first.errors.join(' '))
  assert.deepEqual(first.plantOperationIds.sort(),second.plantOperationIds.sort())
}
for(const id of [tomato,apple,olive,vine]){
  for(const key of ['passaggio1','passaggio2','passaggio2']){
    await again.storage.createPlantOperation({gardenId:garden,plantId:id,operationType:'work',operationDate:'2026-01-03',
      fieldRowId:mixed,idempotencyKey:key,notes:'Lavorazione individuale'})
  }
  const balance=plantBalance(await again.storage.getPlantOperations(id,garden),'2025-11-01','2026-10-31')
  assert.equal(balance.work,2)
  assert.equal(balance.groups.find(g=>g.product==='F2').amount,1)
  assert.equal(balance.npk[0].kg,0.05)
  assert.equal(balance.groups.find(g=>g.product==='T2').amount,0.25)
}
console.log('PASS quattro colture, concime, N, prodotto, due lavorazioni e un reinvio per pianta')
await ok(admin.from('orchard_trees').update({field_row_id:row}).eq('id',apple))
await ok(admin.from('garden_plants').insert({...base,id:randomUUID(),plant_code:'F6',plant_name:'Cambio',position_in_row:2}))
assert.equal((await mixedSync()).success,false)
assert.deepEqual(await snapshot(),baseline)
assert.equal((await again.storage.getPlantOperations(apple,garden))[0].fieldRowId,mixed)
assert.deepEqual(await other.storage.getPlantOperations(apple,garden),[])
console.log('PASS censimento parziale, orto, melo, olivo, vite, campagna e indicatore AI, cambio destinatari')
// Revoke ownership only on this disposable garden, using the same logged-in session.
await ok(admin.from('gardens').update({user_id:other.user.id}).eq('id',garden))
try {
  assert.deepEqual(await again.storage.getPlantOperations(apple,garden),[])
  assert.deepEqual(await snapshot(),[])
  const revoked=await again.client.rpc('save_plant_shares',{p_garden:garden,p_table:'watering_logs',p_parent:water2,
    p_rows:[{plantId:tomato,quantity:1,operationDate:'2025-12-31',unit:'L'}]})
  assert.ok(revoked.error)
} finally {
  await ok(admin.from('gardens').update({user_id:user.id}).eq('id',garden))
}
assert.deepEqual(await snapshot(),baseline)
console.log('PASS revoca e ripristino nella stessa sessione')
const rollbackId=randomUUID()
await ok(admin.from('watering_logs').insert({id:rollbackId,garden_id:garden,field_row_id:row,method:'Manual',
  date:'2026-01-01',watered_at:'2026-01-01T10:00:00Z',liters_applied:10,duration_minutes:0}))
const invalid=await again.client.rpc('save_plant_shares',{p_garden:garden,p_table:'watering_logs',p_parent:rollbackId,
  p_rows:[plants[0],randomUUID()].map(plantId=>({plantId,quantity:5,operationDate:'2026-01-01',unit:'L'}))})
assert.ok(invalid.error)
assert.deepEqual(await ok(admin.from('individual_plant_operations').select('id').eq('parent_operation_id',rollbackId)),[])
console.log('PASS rollback integrale del lotto con un destinatario inesistente')
