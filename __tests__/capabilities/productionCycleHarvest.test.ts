import test from 'node:test'
import assert from 'node:assert/strict'
import { earliestCycleHarvest } from '../../services/productionCycleHarvest'
import type { NotebookEntry } from '../../services/campaignNotebookService'

const treatment:NotebookEntry={kind:'Trattamento',date:'2026-12-28',parcel:'A',parcelId:'a',crop:'',title:'',
  details:{pre_harvest_interval_days:7},sourceTable:'treatment_register',sourceId:'one',warnings:[]}
test('prima raccolta del ciclo con carenza oltre l’anno, area diversa e annullamento',()=>{
  const results=earliestCycleHarvest([treatment,{...treatment,parcelId:'b',details:{pre_harvest_interval_days:99}},
    {...treatment,details:{pre_harvest_interval_days:99,voided_at:'2026-12-29'}},
    {...treatment,date:'2027-03-01',details:{pre_harvest_interval_days:99}}],
  'a','2026-12-01','2027-02-01','2026-12-30')
  assert.deepEqual(results,{earliest:'2027-01-04',incomplete:false})
  assert.equal(earliestCycleHarvest([{...treatment,details:{}}],'a','2026-12-01','2027-02-01','').incomplete,true)
})
