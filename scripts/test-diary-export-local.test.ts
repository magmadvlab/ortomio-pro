// Run with node --conditions=react-server --import tsx --test on the isolated qdc fixtures.
import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID, createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'
import { NextRequest } from 'next/server'
import { GET as csv } from '@/app/api/export/csv/route'
import { GET as pdf } from '@/app/api/export/pdf/route'
import { GET as capabilities } from '@/app/api/auth/capabilities/route'

test('Diario · eventi correnti, storico, isolamento e file reali', async () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  assert.equal(url, 'http://127.0.0.1:54541')
  const admin = createClient(url!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const login = async (n: number) => {
    const db = createClient(url!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)
    const { data, error } = await db.auth.signInWithPassword({
      email: 'qdc'+n+'@example.invalid', password: 'isolated-test-only-2027!',
    })
    assert.ifError(error)
    return data.session!
  }
  const owner = await login(1), other = await login(2)
  const garden = randomUUID(), foreign = randomUUID()
  assert.ifError((await admin.from('gardens').insert([
    { id: garden, user_id: owner.user.id, name: 'Diario locale' },
    { id: foreign, user_id: other.user.id, name: 'Altro diario' },
  ])).error)
  const start = '2026-12-31', end = '2027-01-01'
  const request = (session = owner, from = start, to = end) =>
    new NextRequest('http://localhost/api/export/csv?' + new URLSearchParams({
      dataset: 'diary', garden_id: garden, from, to,
    }), { headers: { authorization: 'Bearer '+session.access_token } })
  const schema = await capabilities(request())
  assert.equal(schema.status, 200)
  assert.equal((await schema.json()).schema.diary_events, true)
  const entries = admin.from('diary_events')
  const id = randomUUID(), second = randomUUID(), cancelled = randomUUID()
  const event = { garden_id: garden, event_date: start, event_type: 'observation', title: 'Vecchio' }
  const original = { ...event, id, idempotency_key: randomUUID(), payload: { photos: ['Privato'] } }
  assert.ifError((await entries.insert(original)).error)
  assert.equal((await entries.insert({ ...original, id: randomUUID() })).error?.code, '23505')
  assert.ifError((await entries.insert([
    { ...event, id: second, title: 'Corretto', source: 'automation' },
    { ...event, id: cancelled, title: 'Annullato' },
    { ...event, id: randomUUID(), title: 'Limite', event_date: end },
    { ...event, id: randomUUID(), title: 'Fuori', event_date: '2027-01-02' },
    { ...event, id: randomUUID(), title: 'Estraneo', garden_id: foreign },
  ], { defaultToNull: false })).error)
  assert.ifError((await entries.update({ title: 'Corretto', description: 'Nota nuova' }).eq('id', id)).error)
  assert.ifError((await entries.update({ status: 'voided', voided_at: new Date().toISOString(), void_reason: 'test' }).eq('id', cancelled)).error)
  const snapshot = async () => Promise.all(['diary_events','diary_event_revisions'].map(async table => {
    const { data, error } = await admin.from(table).select('*').eq('garden_id', garden).order('id')
    assert.ifError(error)
    return data!
  }))
  const before = await snapshot()
  assert.equal(before[1].length, 2)
  for (const get of [csv, pdf]) {
    assert.equal((await get(request(other))).status, 404)
    const response = await get(request())
    assert.equal(response.status, 200)
    const content = Buffer.from(await response.arrayBuffer())
    assert.equal(response.headers.get('X-Content-SHA256'), createHash('sha256').update(content).digest('hex'))
    const text = get === csv ? content.toString() : execFileSync('pdftotext', ['-', '-'], { input: content, encoding: 'utf8' })
    assert.equal(text.match(/Corretto/g)?.length, 2)
    assert.equal(text.match(/Limite/g)?.length, 1)
    assert.match(text, /Nota nuova/)
    assert.doesNotMatch(text, /Annullato|Vecchio|Fuori|Estraneo|Privato/)
    for (const key of [id, second]) assert.equal(text.split(key).length, 2)
  }
  const audit = await admin.from('export_audit_log').select('row_count,source_tables').eq('garden_id', garden)
  assert.ifError(audit.error)
  assert.equal(audit.data?.length, 2)
  for (const row of audit.data!) {
    assert.equal(row.row_count, 3)
    assert.deepEqual(row.source_tables, ['diary_events'])
  }
  assert.deepEqual(await snapshot(), before)
  const empty = await csv(request(owner, '2026-12-30', '2026-12-30'))
  assert.equal(empty.status, 200)
  assert.doesNotMatch(await empty.text(), /Corretto|Limite/)
  const bulk = Array.from({ length: 1001 }, () => ({ ...event, id: randomUUID(), title: 'Pagina' }))
  assert.ifError((await entries.insert(bulk)).error)
  const large = await csv(request())
  assert.equal(large.status, 200)
  const body = await large.text()
  for (const row of bulk) assert.equal(body.split(row.id).length, 2)
})
