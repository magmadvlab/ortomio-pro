import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'

const api = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
assert.equal(api.hostname, '127.0.0.1')
const admin = createClient(api.href,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}})
const existing = await admin.auth.admin.listUsers({perPage:10})
if(existing.error)throw existing.error
assert.equal(existing.data.users.length,0,'Use a new local stack with no existing users')
for(let n=1;n<=5;n++){
  const id='00000000-0000-4000-8000-00000000000'+n
  const created=await admin.auth.admin.createUser({id,email:'qdc'+n+'@example.invalid',email_confirm:true,password:'isolated-test-only-2027!',user_metadata:{first_name:'Test',last_name:'Quaderno'}})
  if(created.error)throw created.error
  assert.equal(created.data.user.id,id)
}
console.log('Created five synthetic accounts. Apply supabase/tests/fixtures/notebook_browser.sql in the same local stack.')

