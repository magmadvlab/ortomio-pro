import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  readSeedMovements,
  seedBalances,
  seedSowingKey,
  validateSeedMove,
  type SeedMovement,
  type SeedPacketRow,
} from '../../services/notebookSeeds'
import type { NotebookEntry } from '../../services/campaignNotebookService'
import { entryKey } from '../../services/workspaceNavigation'

const day = '2026-03-05'
const packet: SeedPacketRow = {
  id: 'p',
  species_name: 'Lattuga',
  variety_name: 'Romana',
  expiry_year: 2028,
  purchase_date: '2026-01-01',
  current_quantity: 100,
  quantity_remaining: 'High',
}
const sow: NotebookEntry = {
  date: day,
  kind: 'Semina',
  sourceTable: 'garden_tasks',
  sourceId: 'task1',
  details: { seed_packet_id: 'p' },
  crop: 'Lattuga',
  parcel: 'A',
  parcelId: 'a',
  title: 'Romana',
  warnings: [],
}
const receipt: SeedMovement = {
  id: 'e3b64087-ed63-4e31-bdac-cd03756ad1b7',
  packetId: 'p',
  product: 'Lattuga · Romana',
  quantity: 50,
  date: day,
  reason: 'Carico',
  note: '',
}
const sown: SeedMovement = {
  ...receipt,
  id: '12495b5c-be50-4372-9fd6-1f523ba31daf',
  quantity: 20,
  reason: 'Semina',
  sowing: { table: 'garden_tasks', id: 'task1', accounted: false },
}

test('un carico e una semina aggiornano la bustina originale, con un solo scarico per collegamento', () => {
  const receive = validateSeedMove([packet], [], receipt, day, [])
  const row = seedBalances([packet], [receive]).packets
  const exit = validateSeedMove(row, [receive], sown, day, [sow])
  const restored = readSeedMovements(JSON.stringify({ version: 1, movements: [receive, exit] }))
  assert.equal(seedBalances([packet], restored).packets[0].current_quantity, 130)
  assert.equal(packet.current_quantity, 100)
  assert.equal(seedSowingKey(exit), entryKey(sow))
  assert.throws(
    () => validateSeedMove(row, restored, { ...exit, id: receipt.id }, day, [sow]),
    /già collegato/,
  )
})
test('un consumo già contabilizzato collega la semina senza cambiare il saldo', () => {
  const m = validateSeedMove(
    [{ ...packet, current_quantity: 0 }],
    [],
    { ...sown, sowing: { ...sown.sowing!, accounted: true } },
    day,
    [sow],
  )
  assert.equal(seedBalances([{ ...packet, current_quantity: 0 }], [m]).packets[0].current_quantity, 0)
})
test('uno scarico richiede una semina valida, la bustina corretta, un intero e disponibilità', () => {
  for (const entry of [
    [],
    [{ ...sow, date: '2025-01-02' }],
    [{ ...sow, details: { seed_packet_id: 'altro' } }],
    [{ ...sow, kind: 'Trapianto' as const }],
  ])
    assert.throws(() => validateSeedMove([packet], [], sown, day, entry))
  for (const quantity of [-1, 0, 2.1, 101])
    assert.throws(() => validateSeedMove([packet], [], { ...sown, quantity }, day, [sow]))
  assert.throws(() => validateSeedMove([packet], [], { ...receipt, date: '2027-01-01' }, day, []))
})
test('le quantità indicative richiedono un conteggio e le bustine vuote partono da zero', () => {
  const unknown = { ...packet, current_quantity: null }
  const rows = seedBalances([unknown], []).packets
  assert.equal(rows[0].current_quantity, null)
  assert.throws(() => validateSeedMove(rows, [], receipt, day, []), /conteggio/)
  const count = validateSeedMove(rows, [], { ...receipt, reason: 'Conteggio', quantity: 4 }, day, [])
  assert.equal(seedBalances(rows, [count]).packets[0].current_quantity, 4)
  assert.equal(seedBalances([packet], [count]).conflicts.size, 1)
  assert.equal(seedBalances([{ ...unknown, quantity_remaining: 'Empty' }], []).packets[0].current_quantity, 0)
})
test('primo carico con nuova bustina e successivo scarico totale', () => {
  const stock = validateSeedMove(
    [],
    [],
    { ...receipt, newPacket: { species: 'Lattuga', variety: 'Romana', expiryYear: 2028 } },
    day,
    [],
  )
  const rows = seedBalances([], [stock]).packets
  const discard = validateSeedMove(rows, [stock], { ...receipt, reason: 'Scarto' }, day, [])
  assert.equal(seedBalances([], [stock, discard]).packets[0].current_quantity, 0)
})
