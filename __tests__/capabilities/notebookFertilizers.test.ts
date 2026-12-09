import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import {
  fertilizerBalances,
  readFertilizerMovements,
  validateFertilizerMove,
  type FertilizerMovement,
} from '../../services/notebookFertilizers'
import { stockBySector } from '../../services/notebookStock'

const day = '2026-12-09'
const base = [
  {
    id: 'inventory',
    fertilizer_name: 'Concime',
    quantity: 125,
    quantity_unit: 'g',
    purchase_date: '2026-10-01',
    expiry_date: null,
    storage_location: 'Ripiano A',
  },
]
const move: FertilizerMovement = {
  id: '66529694-aa8a-4602-8d03-4749d958ca08',
  inventoryId: 'inventory',
  product: 'Concime',
  unit: 'g',
  reason: 'Carico',
  date: day,
  quantity: 0.11,
  reference: 'DDT 6',
  notes: '',
}

test('riusa la stessa voce e unità con quantità decimali, storico e prospetto per settore', () => {
  const receipt = validateFertilizerMove(base, move, day)
  const exit = {
    ...move,
    id: '943c8c0f-04bc-4943-b575-6401bfe6d492',
    reason: 'Reso' as const,
    quantity: 5.09,
  }
  const received = fertilizerBalances(base, [receipt])
  const exits = validateFertilizerMove(received.rows, exit, day)
  const history = readFertilizerMovements(JSON.stringify({ version: 1, movements: [receipt, exits] }))
  const { rows, conflicts } = fertilizerBalances(base, history)
  assert.deepEqual(conflicts, [])
  assert.equal(base[0].quantity, 125)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].quantity, 120.02)
  assert.equal(stockBySector([], rows, false)[0][1][0].unit, 'g')
})
test('un primo carico crea una voce selezionabile anche per gli scarichi a saldo zero', () => {
  const first = validateFertilizerMove(
    [],
    { ...move, newProduct: { type: 'mineral', sector: 'A', expiry: '' } },
    day,
  )
  const rows = fertilizerBalances([], [first]).rows
  const exit = validateFertilizerMove(rows, { ...move, reason: 'Impiego' }, day)
  const none = fertilizerBalances([], [first, exit]).rows
  assert.equal(none[0].quantity, 0)
  assert.equal(stockBySector([], none, false).length, 0)
  assert.equal(stockBySector([], none, true).length, 1)
})
test('rifiuta date e quantità non valide e segnala cambi di unità o di disponibilità', () => {
  for (const patch of [
    { date: '2027-01-01' },
    { date: '2025-01-01' },
    { quantity: 0 },
    { quantity: 0.001 },
    { reason: 'Reso' as const, quantity: 125.01 },
    { unit: 'kg' as const },
  ])
    assert.throws(() => validateFertilizerMove(base, { ...move, ...patch }, day))
  assert.throws(() => validateFertilizerMove([], move, day))
  assert.notEqual(fertilizerBalances([{ ...base[0], quantity_unit: 'ml' }], [move]).conflicts.length, 0)
  assert.notEqual(fertilizerBalances([], [move]).conflicts.length, 0)
  assert.notEqual(
    fertilizerBalances([{ ...base[0], quantity: 0 }], [{ ...move, reason: 'Reso' }]).conflicts.length,
    0,
  )
  assert.throws(() => readFertilizerMovements('{"version":2,"movements":[]}'))
})
