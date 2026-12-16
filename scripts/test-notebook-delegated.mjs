import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
import {unzipSync,strFromU8} from 'fflate'

const api=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
const app=new URL(process.env.NOTEBOOK_TEST_ORIGIN)
assert.equal(api.hostname,'127.0.0.1')
assert.equal(app.hostname,'127.0.0.1')
async function ok(query) {
  const {data,error}=await query
  assert.equal(error,null)
  return data
}
async function account(n){
  const db=createClient(api.origin,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
  const {user,session}=await ok(db.auth.signInWithPassword({email:'qdc'+n+'@example.invalid',password:process.env.NOTEBOOK_TEST_PASSWORD}))
  assert.equal(user.id,'00000000-0000-4000-8000-00000000000'+n)
  return {id:user.id,db,headers:{Authorization:'Bearer '+session.access_token}}
}
const owner=await account(1),delegate=await account(3),other=await account(4)
const gardens=[owner.id,'10000000-0000-4000-8000-000000000001']
const grants=await ok(owner.db.from('notebook_export_grants').insert(gardens.map(garden_id=>({
  garden_id,recipient:delegate.id,period_from:'2026-01-01',period_to:'2026-12-31',
  expires_on:new Date(Date.now()+86400000).toISOString().slice(0,10)
}))).select('id'))
const ids=grants.map(g=>g.id)
const load=(headers,scope=ids)=>fetch(app.origin+'/api/quaderno/delegated?'+scope.map(id=>'grant='+id).join('&'),{headers})
const revoke=scope=>ok(owner.db.from('notebook_export_grants').update({revoked:true}).in('id',scope))
try{
  assert.equal((await load(other.headers)).status,404)
  const response=await load(delegate.headers)
  assert.equal(response.status,200)
  const files=unzipSync(new Uint8Array(await response.arrayBuffer()))
  assert.equal(Object.keys(files).length,3)
  for(const id of gardens){
    const data=JSON.parse(strFromU8(files[id+'.json']))
    assert.equal(data.gardenId,id)
    assert.equal(data.period.from,'2026-01-01')
    assert.ok(Array.isArray(data.evidence.links))
  }
  await revoke([ids[0]])
  assert.equal((await load(delegate.headers)).status,404)
  assert.equal((await load(delegate.headers,[ids[1]])).status,200)
  console.log('OK · delega su due orti, rifiuto lettore, revoca e rifiuto parziale')
}finally{
  await revoke(ids)
}
