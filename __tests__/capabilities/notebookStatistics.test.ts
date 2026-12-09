import assert from 'node:assert/strict'
import { test } from 'node:test'
import { strFromU8, unzipSync } from 'fflate'
import type { NotebookEntry } from '../../services/campaignNotebookService'
import type { ProductionCycle } from '../../services/productionCycleRegister'
import { filterStatistics, statisticsData, statisticsSections } from '../../services/notebookStatistics'
import { statisticsWorkbook } from '../../services/notebookStatisticsWorkbook'

const past: ProductionCycle = {
  id: 'past', parcel: 'a', year: 2025, area: 2, flags: [],
  fields: { name: 'Ciclo passato', crop: 'Grano', start: '2025-01-01', end: '2025-08-01' },
}
const current: ProductionCycle = {
  id: 'current', parcel: 'a', year: 2026, area: 1.5, flags: [],
  fields: { name: 'Ciclo corrente', crop: 'Mais', start: '2026-03-01', end: '2026-11-30',
    flowerStart: '2026-06-10', destination: 'Cooperativa', harvest: '2026-09-10' },
}
const treatment: NotebookEntry = {
  kind: 'Trattamento', date: '2026-06-10', parcel: 'Appezzamento A', parcelId: 'a',
  crop: 'Mais', title: 'Riga & <prova>', sourceTable: 'treatment_register', sourceId: 't1', warnings: [],
  details: { product_name: '=TEST()', dosage: 2 },
}
const irrigation: NotebookEntry = {
  ...treatment, kind: 'Irrigazione', title: 'Irrigazione', sourceId: 'i1', details: { liters_applied: 50 },
}

for (const section of statisticsSections) {
  test(section + ' esporta solamente le righe dell’anteprima', () => {
    const { columns, rows } = statisticsData(section, [past,current], [{id:'a',farm_id:'f'}], [
      treatment, irrigation, {...treatment, date:'2026-02-01'},
      {...treatment, details:{ ...treatment.details, voided_at:'2026-06-11' }},
      {...irrigation, parcelId:'b'},
    ], 'a', { f: 'PZ' })
    const preview = filterStatistics(rows, {
      from: '2026-06-01', to: '2026-06-30', Coltura: 'Mais',
      ...(section === 'Unità produttive' ? { 'Coltura precedente':'Grano', 'Provincia aziendale':'PZ',
        'Sede di conferimento':'Cooperativa', minArea:'1.5', flowerFrom:'2026-06-10' } : {}),
      ...(section === 'Interventi' ? { Intervento:'Trattamento' } : {}),
    })
    assert.equal(preview.length, 1)
    const workbook = unzipSync(statisticsWorkbook(columns, preview))
    const sheet = strFromU8(workbook['xl/worksheets/sheet1.xml'])
    assert.equal(sheet.match(/<row>/g)?.length, 2)
    assert.equal(sheet.match(/<c[ >]/g)?.length, 2 * columns.length)
    for (const column of columns) {
      const value = preview[0].values[column]
      if (typeof value === 'number') assert.ok(sheet.includes('<v>' + value + '</v>'))
      else assert.ok(sheet.includes('>' + value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;') + '</t>'))
    }
    assert.ok(!sheet.includes('<f>'))
  })
}

test('le operazioni del Quaderno rispettano il filtro appezzamento e conservano le unità di misura', () => {
  const operation = { occurred_on:'2026-06-10', operation:'Irrigazioni', parcel_ids:['a'],
    details:{ waterTotal:2.5 }, notes:'Irrigazione registrata' }
  const { rows } = statisticsData('Esportazioni per la sostenibilità', [], [{id:'a',name:'Campo A'}], [],
    'a', {}, [operation, {...operation, parcel_ids:['b']}])
  assert.equal(rows.length, 1)
  assert.equal(rows[0].values.Appezzamento, 'Campo A')
  assert.equal(rows[0].values['Acqua (L)'], 2500)
})
