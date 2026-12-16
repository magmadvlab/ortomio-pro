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
assert.equal(result.filter(r=>!r.error).length,1)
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
