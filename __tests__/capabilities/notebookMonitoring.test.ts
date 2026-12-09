import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addMonitoring,
  applicableThreshold,
  monitoringKey,
  monitoringSections,
  readMonitoring,
  type MonitorRecord,
  type Reading,
  type Threshold,
} from '../../services/notebookMonitoring'
import { notebookHref, readNotebook } from '../../services/workspaceNavigation'

const today = '2026-03-20'
const general: Threshold = {
  kind: 'soglia',
  id: crypto.randomUUID(),
  date: '2026-03-01',
  parcel: '',
  crop: 'Lattuga',
  pest: 'Afidi',
  method: 'visivo',
  value: 15,
  source: 'Scheda aziendale',
  active: true,
}
const field = { ...general, parcel: 'campo', value: 10, id: crypto.randomUUID() }
const observation: Reading = {
  kind: 'rilievo',
  id: crypto.randomUUID(),
  date: today,
  parcel: 'campo',
  crop: 'lattuga',
  pest: '  AFIDI ',
  method: 'visivo',
  value: 10,
  trap: '',
  lotId: '',
  thresholdId: '',
}
const inspect: MonitorRecord = {
  kind: 'ispezione',
  id: crypto.randomUUID(),
  date: today,
  parcel: 'campo',
  finding: 'Da ricontrollare',
  notes: 'Controllo del filare.',
  readingId: observation.id,
  scouting: { id: 's', title: 'Visita al campo' },
}
test('ordine e collegamenti del Quaderno, archivio distinto per orto e account', () => {
  assert.deepEqual(Object.values(monitoringSections), [
    'Gestione soglie di intervento',
    'Trappole e rilievi visivi',
    'Ispezione in campo',
  ])
  for (const detail of Object.keys(monitoringSections)) {
    const ctx = { tab: 'Monitoraggi' as const, detail, garden: 'a', parcel: 'b', year: 2026 }
    assert.deepEqual(readNotebook(new URL(notebookHref(ctx), 'http://localhost').searchParams, 2024), ctx)
  }
  assert.notEqual(monitoringKey('a', 'b'), monitoringKey('b', 'a'))
  assert.notEqual(monitoringKey('a', 'b'), monitoringKey('a', 'c'))
  assert.throws(() => readMonitoring('{"version":3}'))
})
test('confronto per coltura, avversità, campagna, unità e decorrenza con precedenza al campo', () => {
  const rules = [
    field,
    general,
    { ...field, id: crypto.randomUUID(), date: '2026-04-01' },
    { ...field, id: crypto.randomUUID(), date: '2025-03-20' },
  ]
  assert.equal(applicableThreshold(rules, observation)?.id, field.id)
  assert.equal(applicableThreshold(rules, { ...observation, parcel: 'altro' })?.id, general.id)
  assert.equal(applicableThreshold(rules, { ...observation, pest: 'Altro' }), undefined)
  assert.equal(applicableThreshold(rules, { ...observation, crop: 'Altro' }), undefined)
  assert.equal(applicableThreshold(rules, { ...observation, method: 'trappola' }), undefined)
  assert.equal(applicableThreshold(rules, { ...observation, date: '2027-01-03' }), undefined)
})
test('una nuova versione o una disattivazione preserva la soglia del rilievo già registrato', () => {
  const first = addMonitoring([field], observation, 2026, today)
  const next = addMonitoring(first, { ...field, id: crypto.randomUUID(), active: false }, 2026, today)
  assert.equal((next[1] as Reading).thresholdId, field.id)
  assert.equal(applicableThreshold(next, observation), undefined)
  assert.equal(
    applicableThreshold([...next, { ...field, id: crypto.randomUUID(), value: 20 }], observation)?.value,
    20,
  )
})
test('date, percentuali e conteggi sono validati prima del salvataggio', () => {
  for (const patch of [
    { date: '2026-03-21' },
    { date: '2025-12-31' },
    { value: -1 },
    { value: 101 },
    { value: NaN },
    { method: 'trappola' as const, value: 2.5, trap: 'T1' },
    { method: 'trappola' as const, trap: '' },
    { lotId: 'x' },
  ]) {
    assert.throws(() => addMonitoring([], { ...observation, ...patch }, 2026, today))
  }
  assert.doesNotThrow(() =>
    addMonitoring([], { ...observation, value: 0, method: 'trappola', trap: 'T1' }, 2026, today),
  )
})
test('collegamenti del verbale limitati al campo, alla data e a uno scouting per verbale', () => {
  const rows = addMonitoring([field], observation, 2026, today)
  for (const patch of [{ parcel: 'altro' }, { date: '2026-03-19' }, { readingId: crypto.randomUUID() }])
    assert.throws(() => addMonitoring(rows, { ...inspect, ...patch }, 2026, today))
  const saved = addMonitoring(rows, inspect, 2026, today)
  assert.deepEqual(readMonitoring(JSON.stringify({ version: 1, records: saved })), saved)
  assert.throws(() => addMonitoring(saved, { ...inspect, id: crypto.randomUUID() }, 2026, today), /verbale/)
})

test('collega data e revisione del trattamento al rilievo e alla soglia storica', () => {
  const rows = addMonitoring([field], observation, 2026, today)
  const link = {
    kind: 'motivazione' as const,
    id: crypto.randomUUID(),
    date: today,
    parcel: 'campo',
    crop: 'Lattuga',
    treatmentId: crypto.randomUUID(),
    readingId: observation.id,
    revision: 0,
  }
  for (const patch of [
    { date: '2026-03-19' },
    { crop: 'Olivo' },
    { parcel: 'altro' },
    { readingId: field.id },
  ])
    assert.throws(() => addMonitoring(rows, { ...link, ...patch }, 2026, today), /rilievo compatibile/)
  const saved = addMonitoring(rows, link, 2026, today)
  assert.throws(
    () => addMonitoring(saved, { ...link, id: crypto.randomUUID() }, 2026, today),
    /già collegato/,
  )
  const revised = addMonitoring(
    saved,
    { ...link, id: crypto.randomUUID(), date: '2027-01-03', revision: 1 },
    2027,
    '2027-01-03',
  )
  assert.deepEqual(readMonitoring(JSON.stringify({ version: 1, records: revised })), revised)
  assert.equal((revised[1] as Reading).thresholdId, field.id)
  assert.equal(revised[2].date, today)
})

test('ogni monitoraggio richiede una data di calendario esplicita nella campagna', () => {
  for (const row of [general, observation, { ...inspect, readingId: '' }]) {
    for (const date of ['', '2026-02-30', '2025-03-20'])
      assert.throws(() => addMonitoring([], { ...row, date }, 2026, today))
  }
  assert.doesNotThrow(() => addMonitoring([], { ...general, date: '2026-04-01' }, 2026, today))
  assert.throws(() => addMonitoring([], { ...inspect, readingId: '', date: '2026-04-01' }, 2026, today))
})

test('area con più unità, decorrenza e precedenza delle soglie', () => {
  const area: MonitorRecord = {
    kind: 'area',
    id: crypto.randomUUID(),
    date: '2026-03-05',
    parcel: '',
    name: 'Orti',
    parcels: ['campo', 'sud'],
    crop: 'Lattuga',
    pests: ['Afidi', 'Tripidi'],
  }
  const rule = { ...general, areaId: area.id, date: '2026-03-06', id: crypto.randomUUID(), value: 8 }
  assert.doesNotThrow(() => addMonitoring([area], { ...rule, pest: 'Tripidi' }, 2026, today))
  const scoped = addMonitoring([general, area], rule, 2026, today)
  assert.equal(applicableThreshold(scoped, { ...observation, parcel: 'sud' })?.id, rule.id)
  assert.equal(applicableThreshold(scoped, { ...observation, parcel: 'fuori' })?.id, general.id)
  assert.equal(applicableThreshold(scoped, { ...observation, date: '2026-03-05' })?.id, general.id)
  assert.equal(applicableThreshold([...scoped, field], observation)?.id, field.id)
  assert.throws(() => addMonitoring([area], { ...rule, date: '2026-03-04' }, 2026, today))
  assert.throws(() => addMonitoring([area], { ...rule, pest: 'Altro' }, 2026, today))
})
test('posa, cattura, cambio erogatore, rimozione e conferma conservano le proprie date', () => {
  const trap: MonitorRecord = {
    kind: 'posa',
    id: crypto.randomUUID(),
    date: '2026-03-02',
    parcel: 'campo',
    code: 'T1',
    crop: 'Lattuga',
    pest: 'Afidi',
    variety: 'Romana',
    cultivation: 'Pieno campo',
    lotId: 'L1',
  }
  const capture: Reading = {
    ...observation,
    method: 'trappola',
    trap: 'T1',
    pending: true,
    date: '2026-03-03',
  }
  const change: MonitorRecord = {
    id: crypto.randomUUID(),
    kind: 'manutenzione',
    parcel: 'campo',
    date: '2026-03-04',
    installationId: trap.id,
    action: 'Sostituzione erogatore di feromone',
  }
  const remove = { ...change, id: crypto.randomUUID(), action: 'Rimozione' as const, date: '2026-03-05' }
  const confirm: MonitorRecord = {
    kind: 'conferma',
    id: crypto.randomUUID(),
    date: '2026-03-06',
    readingId: capture.id,
    parcel: 'campo',
  }
  let rows = addMonitoring([], trap, 2026, today)
  assert.throws(() => addMonitoring(rows, { ...capture, date: '2026-03-01' }, 2026, today))
  assert.throws(() => addMonitoring(rows, { ...trap, id: crypto.randomUUID() }, 2026, today))
  for (const r of [capture, change, remove, confirm]) rows = addMonitoring(rows, r, 2026, today)
  assert.equal((rows[1] as Reading).installationId, trap.id)
  assert.equal((rows[1] as Reading).lotId, 'L1')
  for (const r of [
    { ...capture, date: today },
    { ...change, date: today },
    { ...remove, date: '2026-03-03' },
    confirm,
  ])
    assert.throws(() => addMonitoring(rows, { ...r, id: crypto.randomUUID() }, 2026, today))
  assert.deepEqual(readMonitoring(JSON.stringify({ version: 1, records: rows })), rows)
})
