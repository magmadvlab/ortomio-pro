// Run only with synthetic local fixtures and an independent metadata restore.
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {createClient} from '@supabase/supabase-js'
import {mkdtemp,readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'

const url=process.env.NEXT_PUBLIC_SUPABASE_URL
assert.equal(url,'http://127.0.0.1:54541')
const db=createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY)
const dir=await mkdtemp(join(process.env.TMPDIR,'photos-'))
const bucket='restore-'+randomUUID()
const ok=async query=>{
  const {data,error}=await query
  assert.equal(error,null)
  return data
}
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const photos=await ok(db.from('notebook_documents').select('id,path,sha256,photo_bytes')
  .not('photo_bytes','is',null))
assert.ok(photos.length)
await ok(db.storage.createBucket(bucket,{public:false}))
for(const row of photos){
  const blob=await ok(db.storage.from('notebook-private').download(row.path))
  const bytes=Buffer.from(await blob.arrayBuffer())
  assert.equal(hash(bytes),row.sha256)
  assert.equal(bytes.length,row.photo_bytes)
  const file=join(dir,row.id)
  await writeFile(file,bytes,{flag:'wx'})
  await ok(db.storage.from(bucket).upload(row.path,await readFile(file),{contentType:blob.type,upsert:false}))
  const copy=await ok(db.storage.from(bucket).download(row.path))
  assert.equal(hash(Buffer.from(await copy.arrayBuffer())),row.sha256)
}
console.log('PASS ripristino privato con SHA-256:',photos.length,'foto')
