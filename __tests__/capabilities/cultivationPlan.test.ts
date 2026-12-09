import test from 'node:test'
import assert from 'node:assert/strict'
import {
  inUnit,
  latestRainForecasts,
  planPages,
  planSection,
  planSections,
  productionUnit,
} from '../../services/cultivationPlan'
import {
  notebookHref,
  notebookReturn,
  readNotebook,
  type NotebookLocation,
} from '../../services/workspaceNavigation'

const location: NotebookLocation = {
  tab: 'Piano di coltivazione',
  garden: 'orto A',
  year: 2026,
  parcel: 'campo',
  detail: '',
}
test('le sette voci del Piano conservano contesto e indirizzo di ritorno', () => {
  assert.deepEqual(Object.values(planSections), [
    'Unità produttive',
    'Successioni colturali',
    'Catasto',
    'Piani di fertilizzazione',
    'Piani di irrigazione',
    'Piogge',
    'Fotografie',
  ])
  for (const key of Object.keys(planSections)) {
    const state = { ...location, detail: key }
    const href = notebookHref(state)
    assert.equal(notebookReturn(href), href)
    assert.deepEqual(readNotebook(new URL(href, 'http://localhost').searchParams, 2024), state)
    assert.equal(planSection(key), key)
  }
  assert.equal(planSection('toString'), undefined)
  assert.equal(readNotebook(new URLSearchParams('tab=Appezzamenti+e+colture'), 2026).tab, 'Appezzamenti e colture')
})

test('priorità del filare sulla zona, campi sconosciuti e intero orto', () => {
  const data = {
    farm_parcels: [
      { id: 'campo', zone_id: 'z' },
      { id: 'campo2', field_row_id: 'filare2' },
    ],
    field_rows: [
      { id: 'filare', zone_id: 'z' },
      { id: 'filare2', zone_id: 'z' },
    ],
  }
  assert.equal(productionUnit(data, 'filare')?.id, 'campo')
  assert.equal(productionUnit(data, 'filare2')?.id, 'campo2')
  assert.equal(inUnit({ data, location }, null, 'z'), true)
  assert.equal(inUnit({ data, location }, 'filare2', 'z'), false)
  assert.equal(inUnit({ data, location }), false)
  assert.equal(inUnit({ data, location: { ...location, parcel: '' } }), true)
})

test('per ogni giorno conserva l’ultima previsione nota e la provenienza, anche a cavallo di campagna', () => {
  const forecast = { forecastDate: '2026-01-01', precipitationMm: 3, source: 'open_meteo_forecast' }
  const rows = [
    {
      log_date: '2026-01-01',
      snapshots: [
        { ...forecast, precipitationMm: 0, source: 'synthetic_fallback' },
        { ...forecast, precipitationMm: null },
      ],
    },
    { log_date: '2025-12-30', snapshots: [forecast, { ...forecast, forecastDate: '2025-12-31' }] },
  ]
  assert.deepEqual(latestRainForecasts(rows, 2026), [
    {
      forecastDate: '2026-01-01',
      generatedFromDate: '2026-01-01',
      precipitationMm: 0,
      source: 'synthetic_fallback',
    },
  ])
})

test('letture paginate e fallimento di una pagina successiva', async () => {
  const items = Array.from({ length: 104 }, (_, n) => n)
  assert.deepEqual(
    await planPages((offset) => Promise.resolve({ data: items.slice(offset, offset + 100), error: null })),
    items,
  )
  await assert.rejects(
    planPages((offset) =>
      Promise.resolve(
        offset ? { data: null, error: new Error('offline') } : { data: items.slice(0, 100), error: null },
      ),
    ),
    /offline/,
  )
})
