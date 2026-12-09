import test from 'node:test'
import assert from 'node:assert/strict'
import { documentViews, documentView, validDuringYear } from '../../services/notebookDocumentViews'

test('le cinque viste seguono la scheda collegata', () => {
  const targets = ['farm_profiles','farm_parcels','treatment_register','farm_operators','farm_equipment']
  assert.deepEqual(targets.map((target_table,index)=>documentView({
    target_table, target_id:'test', event_kind:index===2?'Trattamento':'', label:'Scheda',
  })), documentViews.map(([view])=>view))
  assert.equal(documentView({target_table:'certified_suppliers',target_id:'test',event_kind:'',label:'Fornitore'}),undefined)
})

test('la validità annuale comprende gli estremi e gestisce date mancanti', () => {
  assert.equal(validDuringYear('2026','2025-12-01','2026-01-01'),true)
  assert.equal(validDuringYear('2026','2026-12-31',null),true)
  assert.equal(validDuringYear('2026','2027-01-01',null),false)
  assert.equal(validDuringYear('2026',null,'2025-12-31'),false)
})
