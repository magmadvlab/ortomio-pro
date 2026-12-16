import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import type { PhytoInventoryItemDB } from '../../types'
import type { OfficialProduct } from '../../services/ministryCatalog'
import type { NotebookEntry } from '../../services/campaignNotebookService'
import { currentStockQuantity, stockAlerts, visibleLots, productUsage, stockBySector } from '../../services/notebookStock'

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
  const nord = {id:'uno', name:'Nord'}
  const sud = {id:'due', name:'Sud'}
  const single = {...rows[0], productionUnits:[nord]}
  const both = {...rows[0], parcelId:'', parcel:'Nord, Sud', productionUnits:[nord, sud]}
  const mixed = [rows[0], single, both]
  const all = productUsage(mixed, true)
  assert.deepEqual(all.rows.map(r => [r.total, r.count]), [[1, 2], [0.5, 1]])
  assert.equal(productUsage(mixed, true, 'uno').rows[0].total, 1)
  assert.equal(productUsage(mixed, true, 'uno').unallocated, 1)
  assert.equal(productUsage(mixed, true, 'due').rows.length, 0)
  assert.equal(productUsage(mixed, true, 'due').unallocated, 1)
  assert.equal(productUsage(mixed, false).rows[0].total, 1.5)
})

test('il prospetto conserva lotti e unità, include i prodotti senza settore e filtra solo lo zero', () => {
  const fertilizers = [
    {
      id: 'f',
      fertilizer_name: 'Concime',
      quantity: 125,
      quantity_unit: 'g',
      storage_location: ' A ',
      expiry_date: null,
    },
  ]
  const items = [
    { ...lot, id: '1', storage_location: 'A', quantity: 1, quantity_unit: 'L' },
    { ...lot, id: '2', storage_location: null, quantity: 0 },
    { ...lot, id: '3', storage_location: ' ', quantity: -1 },
  ]
  const groups = stockBySector(items, fertilizers, false)
  assert.deepEqual(
    groups.map(([s, rows]) => [s, rows.map((r) => r.id)]),
    [
      ['A', ['f', '1']],
      ['', ['3']],
    ],
  )
  assert.equal(groups[0][1][0].unit, 'g')
  assert.equal(groups[0][1][1].lot, 'F-1')
  assert.equal(stockBySector(items, fertilizers, true)[1][1].length, 2)
  assert.deepEqual(stockBySector([], [], true), [])
})

test('la soglia opera per lotto prima del filtro e conserva saldi ignoti e movimenti', () => {
  const threshold=0.1
  const lines=[0.09,0.10,0.11].map((quantity,index)=>({id:String(index),category:'Materiale',product:'Prova',lot:String(index),quantity,unit:'kg'}))
  assert.deepEqual(stockBySector([],[],true,lines,threshold)[0][1].map(row=>row.quantity),[0,0,0.11])
  assert.deepEqual(stockBySector([],[],false,lines,threshold)[0][1].map(row=>row.quantity),[0.11])
  assert.deepEqual(lines.map(row=>row.quantity),[0.09,0.10,0.11])
  assert.equal(currentStockQuantity(null,threshold),null)
  assert.equal(currentStockQuantity(-0.02,threshold),-0.02)
  assert.equal(currentStockQuantity(0.09,0),0.09)
})

test('il lotto senza sostanza attiva usa il numero ministeriale anche senza zeri iniziali', () => {
  const product = {...lot, product_name:'Spintor Fly',registration_number:'12768',active_ingredient:''}
  const index = new Map([['012768',{...catalog,active_ingredient:'SPINOSAD'}]])
  for (const term of ['Spintor Fly','spinosad','012768','12768']) {
    assert.deepEqual(visibleLots([product,lot],term,false,index),[product])
  }
  assert.deepEqual(visibleLots([product],'spinosad',false),[])
})
