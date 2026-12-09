import test from 'node:test'
import assert from 'node:assert/strict'
import { sharedExport, createShare, hashShareToken, listShares, resolveShare, revokeShare, ShareError } from '../../services/notebookShare.server'
import { authorityExportParams, authorityExportPeriod } from '../../services/qdcaCompliance'

type Row = Record<string, unknown>
const scope = {from:'2027-01-01', to:'2027-03-01', treatmentIds:['12345678-0000-4000-8000-000000000001']}
function fakeDb() {
  const rows: Row[] = []
  const from = (_t: string) => {
    const dataset = _t === 'treatment_register' ? [{ id: scope.treatmentIds[0], garden_id:'g1', user_id:'u1', voided_at:null, treatment_date:'2027-02-01' }] : rows
    let filters: Array<(r: Row) => boolean> = []
    let mode: 'select' | 'update' = 'select'
    let patch: Row = {}
    const q = {
      insert(r: Row) { const row = { id: `s${rows.length + 1}`, revoked_at: null, last_read_at: null, read_count: 0, created_at: '2027-01-01', ...r }; rows.push(row); mode = 'select'; filters = [x => x === row]; return q },
      select() { return q },
      update(p: Row) { mode = 'update'; patch = p; return q },
      eq(k: string, v: unknown) { filters.push(r => r[k] === v); return q },
      is(k: string, v: unknown) { filters.push(r => r[k] === v); return q },
      order() { return q }, limit() { return q },
      gte(k:string,v:string) { filters.push(r=>String(r[k])>=v); return q },
      lte(k:string,v:string) { filters.push(r=>String(r[k])<=v); return q },
      in(k:string,v:string[]) { filters.push(r=>v.includes(String(r[k]))); return q },
      single: async () => ({ data: rows.filter(r => filters.every(f => f(r)))[0] ?? null, error: null }),
      maybeSingle: async () => ({ data: rows.filter(r => filters.every(f => f(r)))[0] ?? null, error: null }),
      then(res: (v: unknown) => void) {
        const hit = dataset.filter(r => filters.every(f => f(r)))
        if (mode === 'update') hit.forEach(r => Object.assign(r, patch))
        res({ data: hit, error: null })
      },
    }
    return q
  }
  return { rows, db: { from } }
}

test('il link si crea, si risolve e non salva il token in chiaro', async () => {
  const { rows, db } = fakeDb()
  const now = new Date('2027-03-01T10:00:00Z')
  const share = await createShare(db, { ...scope, gardenId: 'g1', userId: 'u1', label: '  Azienda Rossi ', days: 30, now })
  assert.equal(share.token.length, 43)
  assert.equal(share.expiresAt, '2027-03-31T10:00:00.000Z')
  assert.equal(rows[0].token_hash, hashShareToken(share.token))
  assert.ok(!JSON.stringify(rows).includes(share.token))
  assert.equal(rows[0].label, 'Azienda Rossi')
  assert.deepEqual(await resolveShare(db, share.token, now), { ...scope, shareId: 's1', gardenId: 'g1', userId: 'u1' })
  assert.equal((await listShares(db, { gardenId: 'g1', userId: 'u1' })).length, 1)
  assert.equal((await listShares(db, { gardenId: 'g1', userId: 'altro' })).length, 0)
})

test('link scaduto, revocato, malformato o sconosciuto: sempre null', async () => {
  const { db } = fakeDb()
  const now = new Date('2027-03-01T10:00:00Z')
  const share = await createShare(db, { ...scope, gardenId: 'g1', userId: 'u1', days: 1, now })
  assert.equal(await resolveShare(db, share.token, new Date('2027-03-02T10:00:00Z')), null)
  assert.equal(await resolveShare(db, 'x'.repeat(43), now), null)
  assert.equal(await resolveShare(db, 'corto', now), null)
  assert.equal(await revokeShare(db, { id: share.id, userId: 'altro', now }), false)
  assert.equal(await revokeShare(db, { id: share.id, userId: 'u1', now }), true)
  assert.equal(await resolveShare(db, share.token, now), null)
  assert.equal(await revokeShare(db, { id: share.id, userId: 'u1', now }), false)
})

test('periodo, selezione, proprietario e scadenza obbligatori', async () => {
  const { db,rows } = fakeDb()
  const valid = {...scope, gardenId:'g1', userId:'u1', days:30}
  for(const patch of [{treatmentIds:[]},{userId:'altro'},{gardenId:'g2'},{from:'2027-02-05'},{to:'2027-02-30'},{days:null}]) {
    await assert.rejects(createShare(db, {...valid,...patch} as typeof valid),ShareError)
  }
  const link = await createShare(db,valid)
  rows[0].treatment_ids = null
  assert.equal(await resolveShare(db,link.token),null)
  for (const days of [0, -1, 366, 1.5, NaN]) {
    await assert.rejects(createShare(db, { ...scope, gardenId: 'g1', userId: 'u1', days }), ShareError)
  }
})

test('periodo per il controllo: ultimi 12 mesi, anche il 29 febbraio', () => {
  assert.deepEqual(authorityExportPeriod('2027-06-15T08:00:00Z'), { from: '2026-06-15', to: '2027-06-15' })
  assert.deepEqual(authorityExportPeriod('2028-02-29T08:00:00Z'), { from: '2027-02-28', to: '2028-02-29' })
  const p = authorityExportParams('g1', '2027-06-15T08:00:00Z')
  assert.equal(p.get('dataset'), 'phyto_register_eu')
  assert.equal(p.get('includeVoided'), 'true')
  assert.equal(p.get('garden_id'), 'g1')
})

test('il committente non riceve identità, note, dati extra o altre registrazioni', () => {
  const row = {sourceTable:'treatment_register',sourceId:scope.treatmentIds[0],date:'2027-02-01',product:'Prova',
    notes:'privato',cuaa:'privato',license:'privato',operator:'privato',warnings:'privato',futureColumn:'privato'}
  const result = sharedExport({schemaVersion:'1',generatedAt:'',timezone:'Europe/Rome',dataset:'phyto_register_eu',
    gardenName:'privato',gardenId:'privato',period:{from:null,to:null},sourceTables:[],
    rows:[row,{...row,sourceId:'altro'},{...row,voidedAt:'ieri'},{...row,date:'2027-04-01'},{...row,sourceTable:'harvest_logs'}]},scope)
  assert.equal(result.rows.length,1)
  assert.equal(result.rows[0].product,'Prova')
  assert.equal(result.rows[0].sourceId,'intervento-1')
  assert.ok(!JSON.stringify(result).includes(row.sourceId))
  assert.ok(!JSON.stringify(result).includes('privato'))
})
