// Dedicated disposable local Supabase with scripts/seed-notebook-browser.mjs fixtures.
// Creates one synthetic garden. Two products are two separate register requests.
// This is a characterization of the current stock workflow, not an atomic batch.
import assert from 'node:assert/strict'
import {randomUUID as uid} from 'node:crypto'
import {createClient} from '@supabase/supabase-js'

const api=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
assert.equal(api.hostname,'127.0.0.1','Local fixtures only')
const db=createClient(api.origin,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
const admin=createClient(api.origin,process.env.SUPABASE_SERVICE_ROLE_KEY)
const owner='00000000-0000-4000-8000-000000000001'
async function ok(query) {
  const {data,error}=await query
  assert.equal(error,null)
  return data
}
const auth=await ok(db.auth.signInWithPassword({
  email:'qdc1@example.invalid',password:process.env.NOTEBOOK_TEST_PASSWORD,
}))
assert.equal(auth.user.id,owner)

const garden=uid(), lot=uid(),other=uid(),mixed=uid(), day='2026-04-04'
await ok(admin.from('gardens').insert({id:garden,user_id:owner,name:'Collaudo concorrenza'}))
await ok(admin.from('notebook_settings').insert({garden_id:garden,stock_management_enabled:true}))
await ok(admin.from('notebook_stock_activation').insert({garden_id:garden,kind:'agrofarmaci',confirmed_by:owner}))
await ok(admin.from('phyto_inventory').insert([lot,other,mixed].map((id,i)=>({id,user_id:owner,garden_id:garden,product_name:'Prova',registration_number:i===1?'009509':'012768',quantity:[1,0.2,1][i],quantity_unit:'L',lot_code:'TEST-'+i,purchase_date:'2026-01-02'}))))
const stock=async id=>(await ok(db.from('phyto_inventory').select('quantity').eq('id',id).single())).quantity
async function planned(id,amount,unit='l_per_ha'){
 const plan=uid()
 await ok(db.from('nutrition_treatments').insert({id:plan,garden_id:garden,operator_id:owner,operator_name:'Prova locale',product_type:'treatment',catalog_registration_number:id===other?'009509':'012768',product_name:'Test',treatment_type:'pest_control',status:'planned',dosage:amount,dosage_unit:unit,application_method:'spray',scheduled_date:day,inventory_id:id,actual_coverage:10000}))
 return {garden_id:garden,user_id:owner,planner_execution_id:plan,product_name:'Test',crop_name:'Test',treatment_date:day,application_time:'10:00',operator_name:'Prova locale',area_treated:10000,dosage:amount,dosage_unit:unit,target_pest:'Test',eppo_code:'OLVEU',reason:'pest_control'}
}
const submit=t=>db.from('treatment_register').insert(t).select('id,inventory_used,register_warnings,revision_no').single()
const first=await planned(lot,0.6)
// A unique planner execution may only debit once.
const result=await Promise.all([submit(first),submit(first)])
assert.equal(result.filter(r=>!r.error).length,1,JSON.stringify(result))
assert.ok(result.some(r=>r.error?.code==='23505'))
assert.equal(await stock(lot),0.4)
const entry=result.find(r=>!r.error).data
console.log('doppio invio contemporaneo, un solo addebito, saldo',await stock(lot))

// Insufficient stock keeps the recorded use, with a warning and no debit.
const second=await ok(submit(await planned(other,0.6)))
assert.equal(second.inventory_used,null)
assert.equal(await stock(other),0.2)
assert.equal(await stock(lot),0.4)
assert.ok(second.register_warnings.some(x=>x.includes('insufficiente')))
console.log('secondo prodotto insufficiente: trattamento salvato, scarico sospeso. Primo saldo',await stock(lot),'secondo',await stock(other))

const voidOne=()=>db.rpc('revise_notebook_treatment',{p_id:entry.id,p_patch:{},p_void:true,p_expected_revision:0,p_reason:'Operazione duplicata di prova'})
const voids=await Promise.all([voidOne(),voidOne()])
assert.equal(voids.filter(x=>!x.error).length,1)
assert.equal(await stock(lot),0.4)
console.log('doppio annullamento, una conferma, nessun reintegro, saldo',await stock(lot))

const susp=await ok(submit(await planned(mixed,2,'ml_per_liter')))
assert.equal(susp.inventory_used,null)
await ok(db.rpc('revise_notebook_treatment',{p_id:susp.id,p_patch:{mixture_liters:3},p_void:false,p_expected_revision:0,p_reason:'Prova volume'}))
const debit=()=>db.rpc('confirm_notebook_mixture',{p_id:susp.id,p_revision:1,p_reason:'Prova scarico'})
const results=await Promise.all([debit(),debit(),debit()])
assert.ok(results.every(x=>x.data===0.006&&!x.error))
assert.equal(await stock(mixed),0.994)
console.log('tre conferme simultanee dopo volume: scarico unico',await stock(mixed))

const competing=await Promise.all([planned(mixed,0.8),planned(mixed,0.8)])
const uses=await Promise.all(competing.map(t=>ok(submit(t))))
assert.equal(uses.filter(r=>r.inventory_used===0.8).length,1)
assert.equal(uses.filter(r=>r.inventory_used===null && r.register_warnings.some(x=>x.includes('insufficiente'))).length,1)
assert.equal(await stock(mixed),0.194)
console.log('due interventi in concorrenza: uno scaricato e uno sospeso, saldo',await stock(mixed))

// A single intervention with two products and three lots. A shortage holds all.
const extra=uid()
await ok(admin.from('phyto_inventory').insert({id:extra,user_id:owner,garden_id:garden,product_name:'Prova',registration_number:'012768',quantity:1,quantity_unit:'L',lot_code:'ALT',purchase_date:'2026-01-02'}))
const group=await planned(lot,0.6)
const batch={shares:[{lot,quantity:0.2},{lot:extra,quantity:0.4}],products:[
  {registration:'009509',dose:0.6,unit:'l_per_ha',pest:'Test',reason:'disease_control',shares:[{lot:other,quantity:0.6}]}
]}
await ok(db.from('nutrition_treatments').update({phyto_batch:batch}).eq('id',group.planner_execution_id))
const main=await ok(submit(group))
const balances=()=>Promise.all([lot,extra,other].map(stock))
const lines=()=>ok(db.from('notebook_phyto_lines').select('*').eq('job',main.id))
assert.equal((await lines()).length,2)
assert.ok((await lines()).every(row=>row.status==='held'))
assert.deepEqual(await balances(),[0.4,1,0.2])
await ok(admin.from('phyto_inventory').update({quantity:0.7}).eq('id',other))
const retry=()=>ok(db.rpc('post_notebook_phyto_job',{p_job:main.id}))
await Promise.all([retry(),retry()])
assert.deepEqual(await balances(),[0.2,0.6,0.1])
assert.ok((await lines()).every(row=>row.status==='posted'))
const reconcile=()=>ok(db.rpc('review_notebook_phyto_use',{p_id:entry.id,p_revision:1,p_reason:'Prova consumo',p_actual:[0.2]}))
await Promise.all([reconcile(),reconcile()])
assert.equal(await stock(lot),0.6)
assert.ok((await db.rpc('review_notebook_phyto_use',{p_id:entry.id,p_revision:1,p_reason:'Conflitto',p_actual:[0]})).error)
assert.equal(await stock(lot),0.6)
console.log('intervento unico, sospensione integrale, tre lotti, ripresa e rettifica concorrenti OK')

const canceled=()=>db.rpc('revise_notebook_treatment',{p_id:main.id,p_patch:{},p_void:true,p_expected_revision:0,p_reason:'Prova storno parziale'})
await ok(canceled())
const pending=()=>ok(db.rpc('pending_notebook_phyto',{p_garden:garden}))
assert.ok((await pending()).some(x=>x.id===main.id))
const review=(actual)=>db.rpc('review_notebook_phyto_use',{p_id:main.id,p_revision:1,p_reason:'Consumo verificato',p_actual:actual})
const reviews=await Promise.all([review([0,0]),review([0.2,0.4])])
assert.equal(reviews.filter(r=>!r.error).length,1)
assert.ok(!(await pending()).some(x=>x.id===main.id))
assert.deepEqual(await balances(),reviews[0].error?[0.6,0.6,0.1]:[0.8,1,0.1])
console.log('rettifiche concorrenti su quote di due lotti, una sola decisione confermata')

const held=await planned(lot,0.2)
await ok(db.from('nutrition_treatments').update({phyto_batch:{products:[],shares:[{lot:'',quantity:0}]}}).eq('id',held.planner_execution_id))
const waiting=await ok(submit(held))
const before=await stock(lot)
const old=(await ok(db.from('notebook_phyto_lines').select('shares').eq('treatment_id',waiting.id).single())).shares
const correct=()=>db.rpc('correct_notebook_phyto_shares',{p_id:waiting.id,p_revision:0,p_previous:old,p_shares:[{lot,quantity:0.2}],p_reason:'Individuato lotto'})
await ok(correct())
assert.ok((await correct()).error)
assert.equal(await stock(lot),before)
await ok(db.rpc('post_notebook_phyto_job',{p_job:waiting.id}))
assert.equal(await stock(lot),Number((before-0.2).toFixed(3)))
console.log('ripresa con lotto mancante e protezione dalla sovrascrittura OK')

const canceledGroup=await planned(lot,0.1)
const cancelBatch={shares:[{lot,quantity:0.1}],products:[{...batch.products[0],dose:1,shares:[{lot:other,quantity:1}]}]}
await ok(db.from('nutrition_treatments').update({phyto_batch:cancelBatch}).eq('id',canceledGroup.planner_execution_id))
const cancelRoot=await ok(submit(canceledGroup))
const cancelLine=(await ok(db.from('notebook_phyto_lines').select('treatment_id').eq('job',cancelRoot.id).neq('treatment_id',cancelRoot.id).single())).treatment_id
const savedBalance=await stock(lot)
await ok(db.rpc('revise_notebook_treatment',{p_id:cancelLine,p_patch:{},p_void:true,p_expected_revision:0,p_reason:'Prova annullamento parziale'}))
assert.ok((await pending()).some(x=>x.id===cancelRoot.id&&x.issue.includes('solo le righe valide')))
assert.equal(await stock(lot),savedBalance)
const resume=()=>ok(db.rpc('post_notebook_phyto_job',{p_job:cancelRoot.id}))
await Promise.all([resume(),resume()])
assert.equal(await stock(lot),Number((savedBalance-0.1).toFixed(3)))
assert.equal(await stock(other),0.1)
assert.ok(!(await pending()).some(x=>x.id===cancelLine||x.id===cancelRoot.id))
console.log('annullamento su intervento sospeso: nessun automatismo, ripresa singola delle righe valide OK')
