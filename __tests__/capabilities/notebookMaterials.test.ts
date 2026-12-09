import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import {
  materialArchiveKey,
  materialCategories,
  materialUnits,
  stockAmount,
  receiveMaterial,
  withdrawMaterial,
  readMaterialLots,
  remainingAmount,
  materialStockLines,
  materialImported,
  type MaterialLot,
} from '../../services/notebookMaterials'
import { stockBySector } from '../../services/notebookStock'
import { postCloudMaterial, readCloudMaterials } from '../../services/notebookMaterialsCloud'

const day = '2026-12-09'
const lot: MaterialLot = {
  id: '11111111-1111-4111-8111-111111111111',
  category: 'corroboranti',
  date: day,
  amount: stockAmount('1,250'),
  product: 'Prodotto prova',
  code: 'L1',
  unit: 'kg',
  sector: 'A',
  supplier: '',
  document: 'DDT 12',
  expiry: '',
  exits: [],
}
const exit = {
  id: '22222222-2222-4222-8222-222222222222',
  date: day,
  reason: 'Impiego' as const,
  amount: stockAmount('0.250'),
  notes: '',
}

test('quattro categorie distinte per orto e account', () => {
  assert.equal(Object.keys(materialCategories).length, 4)
  assert.deepEqual(materialUnits('trappole'), ['pz', 'confezioni'])
  assert.notEqual(materialArchiveKey('A', 'orto1'), materialArchiveKey('B', 'orto1'))
  assert.notEqual(materialArchiveKey('A', 'orto1'), materialArchiveKey('A', 'orto2'))
  assert.throws(() => materialArchiveKey('', 'orto'))
})
test('saldi, storico, riapertura archivio e stampa mantengono quantità e unità', () => {
  const rows = withdrawMaterial(receiveMaterial([], lot, day), lot.category, lot.id, exit, day)
  const restored = readMaterialLots(JSON.stringify({ version: 1, lots: rows }))
  assert.equal(remainingAmount(restored[0]), 1000)
  assert.equal(restored[0].exits[0].id, exit.id)
  assert.deepEqual(
    stockBySector([], [], false, materialStockLines(restored))[0][1].map((r) => [
      r.product,
      r.quantity,
      r.unit,
    ]),
    [['Prodotto prova', 1, 'kg']],
  )
  assert.equal(materialImported(restored[0], restored[0]), true)
  assert.equal(materialImported(restored[0], lot), false)
  assert.equal(materialImported(lot, { ...lot, code: 'altro' }), false)
  assert.equal(materialImported(lot, restored[0]), true)
})
test('nessun consumo oltre scorta, precedente al carico o frazionato in pezzi', () => {
  assert.throws(() => withdrawMaterial([lot], 'ausiliari', lot.id, exit, day))
  assert.throws(() => withdrawMaterial([lot], lot.category, lot.id, { ...exit, amount: 1300 }, day))
  assert.throws(() => withdrawMaterial([lot], lot.category, lot.id, { ...exit, date: '2026-11-30' }, day))
  assert.throws(() => receiveMaterial([], { ...lot, category: 'trappole', unit: 'pz' }, day))
  assert.throws(() => stockAmount('0.0004'))
  assert.throws(() => readMaterialLots('{"version":2,"lots":[]}'))
})
test('il trasferimento invia gli identificativi originali, mantiene il lotto locale e segnala i conflitti', async () => {
  const local = { ...lot, exits: [exit] }
  const db = {
    rpc: async (name: string, args: any) => {
      assert.equal(name, 'post_notebook_material')
      assert.equal(args.p_garden, 'orto')
      assert.equal(args.p_receipt.id, lot.id)
      assert.equal(args.p_receipt.exits, undefined)
      assert.deepEqual(args.p_exits, [exit])
      return { error: null }
    },
  }
  await postCloudMaterial(db as never, 'orto', local, local.exits)
  assert.equal(local.exits.length, 1)
  await assert.rejects(
    postCloudMaterial(
      { rpc: async () => ({ error: { message: 'material_conflict' } }) } as never,
      'orto',
      local,
      local.exits,
    ),
    /identificativo/,
  )
})
test('la lettura cloud vincola l’orto, pagina la vista e valida le righe', async () => {
  const offsets: number[] = []
  const query = {
    select: () => query,
    eq: (key: string, id: string) => {
      assert.deepEqual([key, id], ['garden_id', 'orto'])
      return query
    },
    order: () => query,
    range: (from: number) => {
      offsets.push(from)
      return { data: Array(from === 0 ? 100 : 1).fill({ record: lot }), error: null }
    },
  }
  const db = {
    from: (table: string) => {
      assert.equal(table, 'notebook_material_balances')
      return query
    },
  }
  assert.equal((await readCloudMaterials(db as never, 'orto')).length, 101)
  assert.deepEqual(offsets, [0, 100])
})
