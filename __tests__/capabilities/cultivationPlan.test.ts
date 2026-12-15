import test from 'node:test'
import assert from 'node:assert/strict'
import {
  inUnit,
  matchesUnitCrop,
  latestRainForecasts,
  planPages,
  planSection,
  planSections,
  productionUnit,
  phytoUnitOptions,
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

test('le successioni conservano le zone di due semine contemporanee e il giorno effettivo', async (t) => {
  const {cropRotationService} = await import('../../services/cropRotationService')
  const rows = ['nord','sud'].map(zone_id => ({
    id: zone_id, garden_id: 'orto', zone_id, field_row_id: null, bed_row_id: null,
    plant_name: 'Pisello', date: '2024-12-30', actual_completed_date: '2025-01-03T10:00:00Z',
  }))
  const db = { from(table: string) {
    const query = {
      select(){return query},order(){return query},eq(){return query},lt(){return query},
      or(){return query},in(){return query},not(){return query},
      then(done: (value: unknown) => void){done({data:table==='garden_tasks'?rows:[],error:null})},
    }
    return query
  } }
  t.mock.method(cropRotationService as unknown as {getClient:()=>unknown}, 'getClient', () => db)
  const cycles = await cropRotationService.getHistory('orto')
  assert.deepEqual(cycles.map(c => [c.zoneId,c.plantedDate,c.year]), [
    ['nord','2025-01-03',2025], ['sud','2025-01-03',2025],
  ])
})

test('le unità del trattamento recuperano colture e varietà dal proprio filare prima della zona', () => {
  const options = phytoUnitOptions([
    { id: 'nord', name: 'Campo nord', pcg_reference: 'PCG1', cadastral_municipality: 'Faenza', area_ha: 2, field_row_id: 'filare1', zone_id: null },
    { id: 'sud', name: 'Campo sud', pcg_reference: 'PCG2', cadastral_municipality: '', area_ha: 4, field_row_id: null, zone_id: 'zona' },
  ], [
    { id: 'filare1', cultivar: 'Pomodoro', zoneId: 'zona' },
    { id: 'filare2', cultivar: 'Lattuga', zoneId: 'zona' },
  ], [{ id: 'zona', primaryCultivar: 'Lattuga' }], [
    { fieldRowId: 'filare1', plantName: 'Pomodoro', variety: 'Datterino' },
    { fieldRowId: 'filare2', plantName: 'Lattuga', variety: 'Romana' },
    { fieldRowId: 'estraneo', plantName: 'Carota', variety: 'Nantes' },
  ])
  assert.deepEqual(options, [
    { id: 'nord', name: 'Campo nord', code: 'PCG1', municipality: 'Faenza', hectares: 2, crops: ['Pomodoro'], varieties: ['Datterino'], cropVarieties:[{crop:'Pomodoro',variety:'Datterino'}] },
    { id: 'sud', name: 'Campo sud', code: 'PCG2', municipality: '', hectares: 4, crops: ['Lattuga'], varieties: ['Romana'], cropVarieties:[{crop:'Lattuga',variety:'Romana'}] },
  ])
})

test('il trattamento trova anche coltura e varietà del piano senza filare o zona', () => {
  const options = phytoUnitOptions([
    { id: 'campo', name: 'Campo', pcg_reference: '', cadastral_municipality: '', area_ha: 1, field_row_id: null, zone_id: null },
  ], [], [], [], [
    {parcel:'campo', fields:{crop:'Vite',variety:'Merlot'}},
    {parcel:'campo', fields:{crop:'Vite',variety:'Merlot'}},
    {parcel:'altro', fields:{crop:'Olivo',variety:'Leccino'}},
  ])
  assert.deepEqual(options[0].crops,['Vite'])
  assert.deepEqual(options[0].varieties,['Merlot'])
})

test('il filtro non combina coltura e varietà di cicli diversi dello stesso campo',()=>{
  const [unit] = phytoUnitOptions([
    {id:'campo',name:'Campo',pcg_reference:'',cadastral_municipality:'',area_ha:1,field_row_id:null,zone_id:null},
  ],[],[],[],[
    {parcel:'campo',fields:{crop:'Vite',variety:'Merlot'}},
    {parcel:'campo',fields:{crop:'Olivo',variety:'Leccino'}},
  ])
  assert.equal(matchesUnitCrop(unit,'Vite','Leccino'),false)
  assert.equal(matchesUnitCrop(unit,'Vite','Merlot'),true)
  assert.equal(matchesUnitCrop(unit,'','Leccino'),true)
})
