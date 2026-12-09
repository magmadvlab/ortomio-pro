import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import type { PhytoInventoryItemDB } from '../../types'
import type { OfficialProduct } from '../../services/ministryCatalog'
import type { NotebookEntry } from '../../services/campaignNotebookService'
import { stockAlerts, visibleLots, productUsage } from '../../services/notebookStock'

const day = '2026-12-09'
const lot = {
  product_name: 'Prodotto prova',
  quantity: 1,
  lot_code: 'F-1',
  active_ingredient: 'Componente A',
  expiry_date: day,
} as PhytoInventoryItemDB
const catalog = { status: 'Autorizzato', authorization_expires: day } as OfficialProduct

test('giacenze positive e lotti esauriti, ricerca per composizione e settore', () => {
  const empty = { ...lot, quantity: 0, storage_location: 'Ripiano B' }
  assert.deepEqual(visibleLots([lot, empty], 'componente', false), [lot])
  assert.deepEqual(visibleLots([lot, empty], 'ripiano', true), [empty])
})

test('scadenza del lotto, scadenza autorizzazione, revoca e numero sconosciuto', () => {
  assert.deepEqual(stockAlerts(lot, catalog, day), [])
  assert.deepEqual(stockAlerts(lot, undefined, day), ['Autorizzazione da verificare'])
  assert.deepEqual(stockAlerts({ ...lot, expiry_date: '2025-01-01' }, catalog, day), ['Lotto scaduto'])
  assert.deepEqual(stockAlerts(lot, { ...catalog, revoked_from: day }, day), ['Revoca indicata nel catalogo'])
  assert.deepEqual(stockAlerts(lot, { ...catalog, authorization_expires: '2025-01-01' }, day), [
    'Autorizzazione scaduta',
  ])
})

test('gli impieghi distinguono kg e litri, campi omonimi, annullamenti e quantità ignote', () => {
  const treatment = (field: string, unit: string, dose: number, voided = false): NotebookEntry => ({
    sourceTable: 'treatment_register',
    sourceId: '1',
    kind: 'Trattamento',
    crop: 'Mais',
    date: day,
    title: 'Prodotto',
    parcelId: field,
    parcel: 'Nord',
    warnings: [],
    details: { dosage: dose, dosage_unit: unit, voided_at: voided ? day : null },
  })
  const rows = [
    treatment('uno', 'g', 500),
    treatment('due', 'kg', 1),
    treatment('uno', 'L', 2),
    treatment('uno', 'kg', 10, true),
    treatment('uno', '?', 1),
  ]
  const annual = productUsage(rows, false)
  assert.deepEqual(
    annual.rows.map((r) => [r.total, r.unit, r.count]),
    [
      [1.5, 'kg', 2],
      [2, 'L', 1],
    ],
  )
  assert.equal(annual.missing, 1)
  assert.equal(productUsage(rows, true).rows.length, 3)
})
