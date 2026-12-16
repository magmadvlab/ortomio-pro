// Only the disposable local stack. The API layer enforces safe updates,
// which a direct psql invocation does not reproduce.
import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'

const url=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
assert.equal(url.hostname,'127.0.0.1')
const db=createClient(url.origin,process.env.SUPABASE_SERVICE_ROLE_KEY)
async function read(){
  const rows=[]
  for(let offset=0;;offset+=500){
    const {data,error}=await db.from('phyto_catalog').select('*')
      .order('registration_number').range(offset,offset+499)
    assert.ifError(error)
    rows.push(...data)
    if(data.length<500)return rows
  }
}
const original=await read()
assert.ok(original.length>=15000)
const date=original[0].source_date
assert.ok(original.every(row=>row.source_date===date))
const publish=(rows,day=date)=>db.rpc('publish_phyto_catalog',{p_source_date:day,p_rows:rows})
const repeat=await publish(original)
assert.ifError(repeat.error)
assert.equal(repeat.data,original.length)
assert.ok((await publish(original.slice(0,100))).error)
assert.ok((await publish(original,'2000-01-01')).error)
const invalid=original.slice()
invalid[0]=invalid[1]
assert.equal((await publish(invalid)).error?.code,'23505')
assert.deepEqual(await read(),original)
const corrected=original.slice()
corrected[0]={...original[0],name:'Rettifica temporanea in locale'}
try {
  assert.ifError((await publish(corrected)).error)
  assert.deepEqual(await read(),corrected)
} finally {
  assert.ifError((await publish(original)).error)
}
assert.deepEqual(await read(),original)
console.log('PASS API catalogo · edizione invariata, incompleta, precedente, duplicata, rettificata e ripristinata',original.length)
