// Eseguire esclusivamente su una nuova istanza Supabase locale sacrificabile.
// Crea due account e conserva i dati sintetici per la prova di ripristino.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { unzipSync } from 'fflate'
import { jsPDF } from 'jspdf'

const { NEXT_PUBLIC_SUPABASE_URL: api, NEXT_PUBLIC_SUPABASE_ANON_KEY: key,
  SUPABASE_SERVICE_ROLE_KEY: serviceKey, Q9_APP: app } = process.env
assert.equal(api, 'http://127.0.0.1:58261')
assert.equal(app, 'http://127.0.0.1:3295')
assert.ok(serviceKey && key)
const client = k => createClient(api, k, { auth: { autoRefreshToken: false, persistSession: false } })
const admin = client(serviceKey)
const sha = body => createHash('sha256').update(body).digest('hex')
function read({ data, error }) {
  if (error) throw Error([error.code, error.message].join(' '))
  return data
}
async function account() {
  const email = randomUUID() + '@example.invalid'
  const password = randomUUID() + randomUUID()
  const db = client(key)
  const { user } = read(await admin.auth.admin.createUser({ email, password, email_confirm: true }))
  const { session } = read(await db.auth.signInWithPassword({ email, password }))
  const { id } = read(await db.from('gardens').insert({ user_id: user.id, name: 'Collaudo ' + randomUUID() }).select('id').single())
  return { db, garden: id, token: session.access_token, uid: user.id }
}
const a = await account()
const b = await account()
const garden = a.garden
async function request(who, path, init = {}, expected = 200) {
  const res = await fetch(app + '/api/' + path, { ...init, redirect: 'error', headers: {
    ...init.headers, ...(who ? { Authorization: 'Bearer ' + who.token } : {}),
  } })
  if (expected !== null) assert.equal(res.status, expected, path.split('?')[0] + ' HTTP ' + res.status)
  return res
}
const rpc = (who, name, args) => who.db.rpc(name, { p_garden: garden, ...args })
const row = { id: 'TEST-1', product: 'ProdottoUno', crop: 'Mela', area: 5000,
  dose: 2, unit: 'l_per_ha', date: '2025-03-01', medium: 'carta', firstNote: '2025-03-02' }
const add = (who, r) => rpc(who, 'import_notebook_treatment', { p_sha: sha(JSON.stringify(r)), p_row: r })
assert.ok((await add(b, row)).error)
const attempts = await Promise.all([add(a, row), add(a, row)])
assert.deepEqual(attempts.map(read).sort(), ['duplicate', 'inserted'])
assert.equal(read(await add(a, { ...row, dose: 4 })), 'conflict')
assert.equal(read(await add(a, { ...row, id: 'TEST-2', product: 'PrivatoDue' })), 'inserted')
const snapshot = () => rpc(a, 'notebook_snapshot', { p_owner: null, p_phyto: false })
assert.ok((await rpc(b, 'notebook_snapshot', { p_owner: null, p_phyto: false })).error)
const original = read(await snapshot()).treatment_register
assert.equal(original.length, 2)
const t = original.find(r => r.product_name === row.product)
const change = fraction => rpc(a, 'save_notebook_detail', {
  p_table: 'treatment_register', p_id: t.id, p_expected: t.book_version, p_request: randomUUID(),
  p_reason: 'Ripartizione', p_detail: { ...t.book_detail, cropHa: '2', fraction },
})
const edits = await Promise.all([change('A'), change('B')])
assert.equal(edits.filter(x => !x.error).length, 1)
assert.ok(edits.some(x => x.error?.message.includes('revision_conflict')))
console.log('OK Auth, isolamento, importazione concorrente e conflitto di versione')

const docs = 'quaderno/documents?garden=' + garden
const upload = async (who, title, supersedes = '', expected = 200) => {
  const form = new FormData()
  for (const [k,v] of Object.entries({ title, category: 'Fattura', campaign: '2025', reference: 'R1',
    valid_until: '', supersedes, reason: supersedes ? 'Correzione' : '' })) form.set(k, v)
  const pdf = new jsPDF()
  pdf.text(title, 10, 10)
  const file = pdf.output('arraybuffer')
  form.set('file', new Blob([file], { type: 'application/pdf' }), 'prova.pdf')
  const res = await request(who, docs, { method: 'POST', body: form }, expected)
  return { status: res.status, digest: sha(Buffer.from(file)) }
}
const list = async who => read(await who.db.from('notebook_documents').select('id,path,sha256,supersedes').eq('garden_id', garden))
await upload(b, 'Altro', '', 404)
const initial = await upload(a, 'Originale')
const [first] = await list(a)
assert.equal(first.sha256, initial.digest)
assert.deepEqual(await list(b), [])
const replacements = await Promise.all(['A','B'].map(title => upload(a, title, first.id, null)))
assert.deepEqual(replacements.map(r => r.status).sort(), [200,409])
const documents = await list(a)
assert.equal(documents.length, 2)
const bucket = 'notebook-private'
assert.equal(read(await admin.storage.from(bucket).list(garden)).length, 2)
for (const doc of documents) {
  const path = docs + '&id=' + doc.id
  await request(null, path, {}, 401)
  await request(b, path, {}, 404)
  assert.equal(sha(Buffer.from(await (await request(a, path)).arrayBuffer())), doc.sha256)
  for (const db of [client(key), a.db, b.db]) assert.ok((await db.storage.from(bucket).download(doc.path)).error)
}
console.log('OK originali e SHA-256, sostituzione concorrente, accessi diretti Storage negati')

const json = (body, method = 'POST') => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const share = 'quaderno/share'
const link = async (ids = [t.id]) => (await request(a, share, json({ garden_id: garden, days: 1,
  from: '2025-01-01', to: '2025-12-31', treatmentIds: ids }), 201)).json()
function publicRead(l, status = 200, format = 'json') {
  const body = new FormData()
  body.set('format', format)
  body.set('token', new URL(l.url).hash.slice(1))
  return request(null, 'quaderno/shared', { method: 'POST', body }, status)
}
const l = await link()
const shared = await (await publicRead(l)).json()
assert.equal(shared.rows.length, 1)
assert.equal(shared.rows[0].product, row.product)
for (const value of ['PrivatoDue', garden, first.path, t.id]) assert.ok(!JSON.stringify(shared).includes(value))
for (const format of ['csv', 'pdf']) await publicRead(l, 200, format)
await request(b, share, json({ id: l.id }, 'DELETE'), 404)
await request(a, share, json({ id: l.id }, 'DELETE'))
await publicRead(l, 404)
console.log('OK link anonimo limitato, PDF, CSV, JSON e revoca')

const zip = 'export/zip?garden_id=' + garden
await request(b, zip, {}, 404)
const download = await request(a, zip)
const bytes = new Uint8Array(await download.arrayBuffer())
assert.equal(sha(bytes), download.headers.get('x-content-sha256'))
const files = unzipSync(bytes)
const parse = name => JSON.parse(new TextDecoder().decode(files[name]))
for (const f of parse('indice.json').files) assert.equal(sha(files[f.name]), f.sha256)
assert.equal(parse('documents.json').length, 2)
assert.equal(parse('quaderno.json').rows.find(r => r.product === row.product).totalProduct, 1)
assert.equal(parse('imports.json').length, 2)
const expired = await link()
read(await admin.from('notebook_shares').update({ expires_at: '2025-01-01T00:00:00Z' }).eq('id', expired.id))
await publicRead(expired, 404)
const data = Array.from({ length: 500 }, (_, i) => ({
  garden_id: garden, user_id: a.uid, crop_name: 'Mela', treatment_date: '2025-03-01',
  product_name: 'Campione ' + i, dosage_unit: 'kg', dosage: 1, area_treated: 5000,
}))
const ids = read(await a.db.from('treatment_register').insert(data).select('id')).map(r => r.id)
const second = await link(ids)
const publicRows = (await (await publicRead(second)).json()).rows
assert.equal(publicRows.length, 500)
assert.equal(new Set(publicRows.map(r => r.sourceId)).size, 500)
assert.ok(publicRows.every(r => r.product.startsWith('Campione ')))
const privateCopy = await request(a, zip)
const restored = unzipSync(new Uint8Array(await privateCopy.arrayBuffer()))
assert.equal(JSON.parse(new TextDecoder().decode(restored['quaderno.json'])).rows.length, 502)
console.log('OK scadenza, 500 righe condivise e 502 righe nella copia privata')
read(await a.db.rpc('archive_garden', { p_garden_id: garden }))
await publicRead(second, 404)
await upload(a, 'Archiviato', '', 403)
assert.ok((await add(a, row)).error)
assert.equal(read(await snapshot()).treatment_register.length, 502)
await request(a, docs + '&id=' + first.id)
await request(a, zip)
console.log('OK ZIP, revoca automatica e sola lettura dopo archiviazione')
