// Dopo il ripristino dei dati SQL in un secondo Supabase locale, con Storage vuoto.
// Verifica gli originali dei documenti di prova senza sovrascrivere alcun oggetto.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'

const { SUPABASE_SERVICE_ROLE_KEY, RESTORE_SERVICE_ROLE_KEY, TMPDIR } = process.env
assert.ok(TMPDIR && SUPABASE_SERVICE_ROLE_KEY && RESTORE_SERVICE_ROLE_KEY)
const dir = await mkdtemp(join(TMPDIR, 'notebook-storage-'))
const options = { auth: { autoRefreshToken: false, persistSession: false } }
const source = createClient('http://127.0.0.1:58261', SUPABASE_SERVICE_ROLE_KEY, options)
const target = createClient('http://127.0.0.1:58361', RESTORE_SERVICE_ROLE_KEY, options)
const hash = data => createHash('sha256').update(data).digest('hex')
const storage = db => db.storage.from('notebook-private')
function read({ data, error }) {
  if (error) throw Error(error.message)
  return data
}
async function documents(db) {
  const { count, data, error } = await db.from('notebook_documents')
    .select('id,path,sha256', { count: 'exact' }).order('id')
  if (error) throw Error(error.message)
  assert.ok(count > 0 && data.length === count)
  return data
}
const original = await documents(source)
assert.deepEqual(await documents(target), original)
assert.deepEqual(read(await storage(target).list()), [])
const files = []
for (const doc of original) {
  const blob = read(await storage(source).download(doc.path))
  const bytes = Buffer.from(await blob.arrayBuffer())
  assert.equal(hash(bytes), doc.sha256)
  await writeFile(join(dir, doc.id), bytes, { flag: 'wx', mode: 0o600 })
  files.push({ ...doc, contentType: blob.type })
}
const manifest = join(dir, 'manifest.json')
await writeFile(manifest, JSON.stringify(files), { flag: 'wx', mode: 0o600 })
for (const file of JSON.parse(await readFile(manifest, 'utf8'))) {
  const bytes = await readFile(join(dir, file.id))
  assert.equal(hash(bytes), file.sha256)
  read(await storage(target).upload(file.path, bytes, { contentType: file.contentType, upsert: false }))
  const recovered = read(await storage(target).download(file.path))
  assert.equal(hash(Buffer.from(await recovered.arrayBuffer())), file.sha256)
}
console.log('OK Storage, originali ripristinati e verificati con SHA-256', files.length)
