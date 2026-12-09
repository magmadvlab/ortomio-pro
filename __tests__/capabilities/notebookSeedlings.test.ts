import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildEntries } from '../../services/campaignNotebookService'
import {
  seedlingBalances,
  readSeedlingMovements,
  validateSeedlingMove,
  type SeedlingMovement,
  type SeedlingBatchRow,
} from '../../services/notebookSeedlings'
const day = '2026-03-05'
const batch: SeedlingBatchRow = {
  id: 'b',
  plant_name: 'Lattuga',
  variety: null,
  sowing_date: '2026-02-01',
  quantity: 20,
  initial_quantity: 18,
  current_quantity: null,
  location: 'Greenhouse',
}
const move: SeedlingMovement = {
  id: '984a78a4-07c8-4c79-8fb2-69231dddc990',
  batchId: 'b',
  product: 'Lattuga',
  date: day,
  quantity: 8,
  reason: 'Trapianto',
  note: '',
  transplant: { table: 'planting_batches', id: 't', accounted: false },
}
const entries = buildEntries({
  planting_batches: [{ id: 't', transplanting_date: day, seedling_batch_id: 'b', plants_count: 8 }],
})
test('un carico seguito da trapianto mantiene identità del lotto e saldo del vivaio', () => {
  const receive = validateSeedlingMove(
    [batch],
    [],
    { ...move, id: crypto.randomUUID(), reason: 'Carico', transplant: undefined },
    day,
    [],
  )
  const added = seedlingBalances([batch], [receive]).batches
  assert.equal(added[0].current_quantity, 26)
  const exit = validateSeedlingMove(added, [receive], move, day, entries)
  const history = readSeedlingMovements(JSON.stringify({ version: 1, movements: [receive, exit] }))
  assert.equal(seedlingBalances([batch], history).batches[0].current_quantity, 18)
  assert.equal(batch.current_quantity, null)
  assert.throws(() => validateSeedlingMove(added, history, move, day, entries), /già collegato/)
})
test('il collegamento a consumo già scalato conserva lo zero e non ricrea disponibilità', () => {
  const empty = { ...batch, current_quantity: 0 }
  const link = validateSeedlingMove(
    [empty],
    [],
    { ...move, transplant: { ...move.transplant!, accounted: true } },
    day,
    entries,
  )
  assert.equal(seedlingBalances([empty], [link]).batches[0].current_quantity, 0)
  assert.throws(() => validateSeedlingMove([empty], [], move, day, entries), /giacenza/)
})
test('controlli su quantità, data, lotto ed effettiva esecuzione del trapianto', () => {
  for (const change of [
    { quantity: 0 },
    { quantity: 2.5 },
    { quantity: 9 },
    { date: '2027-01-01' },
    { batchId: 'altro' },
  ])
    assert.throws(() => validateSeedlingMove([batch], [], { ...move, ...change }, day, entries))
  const task = { id: 'task', date: day, task_type: 'Transplant', seedling_batch_id: 'b', completed: true }
  const m = { ...move, transplant: { ...move.transplant!, table: 'garden_tasks' as const, id: 'task' } }
  assert.doesNotThrow(() => validateSeedlingMove([batch], [], m, day, buildEntries({ garden_tasks: [task] })))
  assert.throws(() =>
    validateSeedlingMove(
      [batch],
      [],
      m,
      day,
      buildEntries({ garden_tasks: [{ ...task, completed: false }] }),
    ),
  )
})
test('un lotto acquistato entra con il suo settore e il reso totale lo esaurisce', () => {
  const receive = validateSeedlingMove(
    [],
    [],
    {
      ...move,
      reason: 'Carico',
      transplant: undefined,
      newBatch: {
        species: 'Lattuga',
        variety: '',
        source: 'nursery',
        location: 'Indoor',
        nurseryName: 'Vivaio',
      },
    },
    day,
    [],
  )
  const rows = seedlingBalances([], [receive]).batches
  const exit = validateSeedlingMove(
    rows,
    [receive],
    { ...move, reason: 'Reso', transplant: undefined },
    day,
    [],
  )
  assert.equal(rows[0].location, 'Indoor')
  assert.equal(seedlingBalances([], [receive, exit]).batches[0].current_quantity, 0)
  assert.equal(seedlingBalances([{ ...batch, initial_quantity: null }], []).batches[0].current_quantity, 20)
})
