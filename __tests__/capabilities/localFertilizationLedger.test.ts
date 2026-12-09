import { randomUUID } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { appendLocalFertilization, localFertilizationRows, readFertilizerLedger } from '../../services/localFertilizationLedger'
import { fertilizerBalances } from '../../services/notebookFertilizers'

const operationId = randomUUID()
const gardenId = randomUUID()
const date = '2026-03-10'
const base = ['Organico', 'Soluzione'].map((fertilizer_name, i) => ({
  id: randomUUID(), fertilizer_name, quantity: 10, quantity_unit: i ? 'L' : 'kg',
  storage_location: null, expiry_date: null, purchase_date: '2026-03-01',
}))
const labels = {
  productionUnits: ['Orto nord', 'Orto sud'].map(name => ({id: randomUUID(), name})),
  equipment: [{id: randomUUID(), name: 'Distribuitore'}],
  operators: [{id: randomUUID(), name: 'Ada'}],
}
const draft = { operationId, gardenId, date, productionUnitIds: labels.productionUnits.map(row => row.id),
  products: [
    {inventoryId: base[0].id, movementId: operationId, quantity: 0.75, unit: 'kg' as const},
    {inventoryId: base[1].id, movementId: randomUUID(), quantity: 3, unit: 'L' as const},
  ],
  equipmentIds: [labels.equipment[0].id], operatorIds: [labels.operators[0].id],
  notes: 'Controllo appezzamenti', applicationMethod: 'fertigation', waterVolume: '25 L/ha', totalWater: '80 L',
}
const receipt = {id: randomUUID(), inventoryId: base[0].id, product: base[0].fertilizer_name, quantity: 0.5,
  unit: 'kg', date, reason: 'Carico', reference: '', notes: ''}
const previous = readFertilizerLedger(JSON.stringify({version: 1, movements: [receipt]}))

test('archivio precedente, nove gruppi, due scarichi, rilettura e secondo invio', () => {
  const saved = appendLocalFertilization(previous, base, draft, labels, date)
  const reopened = readFertilizerLedger(JSON.stringify(saved),gardenId)
  assert.throws(()=>readFertilizerLedger(JSON.stringify(saved),randomUUID()),/altro orto/)
  assert.deepEqual(fertilizerBalances(base, reopened.movements).rows.map(r => r.quantity), [9.75,7])
  assert.deepEqual(reopened.movements[0], receipt)
  const rows = localFertilizationRows(reopened, gardenId)
  assert.equal(rows.length, 2)
  assert.equal(rows[1].notebook_operation_id, operationId)
  const row = rows[0]
  assert.equal(row.application_date, date)
  assert.equal(row.notes, draft.notes)
  assert.equal(row.application_method, draft.applicationMethod)
  assert.deepEqual(row.notebook_details.products.map(p => [p.name,p.unit,p.quantity]), [['Organico','kg',0.75],['Soluzione','L',3]])
  assert.deepEqual(new Set(row.notebook_details.productionUnits.map(x=>x.name)),new Set(['Orto nord','Orto sud']))
  assert.deepEqual(row.notebook_details.operators,labels.operators)
  assert.deepEqual(row.notebook_details.equipment,labels.equipment)
  assert.equal(row.notebook_details.waterVolume,draft.waterVolume)
  assert.equal(row.notebook_details.totalWater,draft.totalWater)
  assert.deepEqual(localFertilizationRows(reopened, randomUUID()), [])
  assert.equal(appendLocalFertilization(reopened,base,draft,labels,date),reopened)
  assert.throws(()=>appendLocalFertilization(reopened,base,{...draft,notes:'Altra nota'},labels,date))
})

test('rigetta date errate e secondo scarico impossibile senza scritture parziali', () => {
  const before = JSON.stringify(previous)
  for (const invalid of ['', '2026-02-30','2026-03-11','2026-02-01']) {
    assert.throws(()=>appendLocalFertilization(previous,base,{...draft,date:invalid},labels,date))
  }
  assert.throws(()=>appendLocalFertilization(previous,base,{...draft, products:[
    draft.products[0], {...draft.products[1], quantity:11},
  ]},labels,date))
  assert.equal(JSON.stringify(previous),before)
})

test('il trasferimento richiede la ricevuta dell’intervento anche quando gli scarichi esistono già', async () => {
  const {pendingFertilizerMovements}=await import('../../services/localFertilizationLedger')
  const ledger=appendLocalFertilization(previous,base,draft,labels,date)
  const applicationMoves=ledger.movements.filter(move=>move.reason==='Impiego')
  assert.deepEqual(pendingFertilizerMovements(ledger,ledger.movements,new Map()),applicationMoves)
  const canonical=ledger.applications[0].input
  const reordered=Object.fromEntries(Object.entries(canonical).reverse())
  const remote=ledger.movements.map(move=>move.reason==='Impiego'?{...move,product:'Rinominato successivamente'}:move)
  assert.deepEqual(pendingFertilizerMovements(ledger,remote,new Map([[operationId,reordered]])),[])
  assert.deepEqual(pendingFertilizerMovements(ledger,remote,new Map([[operationId,{...canonical, notes:'Diversa'}]])),applicationMoves)
})
