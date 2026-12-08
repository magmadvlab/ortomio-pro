import test from 'node:test'
import assert from 'node:assert/strict'
import { buildEntries, campaignView, harvestWarnings } from '../../services/campaignNotebookService'
const rows = buildEntries({
  farm_parcels:[{id:'p',name:'Est',field_row_id:'f'}],
  treatment_register:[{id:'a',treatment_date:'2026-12-30',field_row_id:'f',parcel_id:'p',parcel_label:'Est',pre_harvest_interval_days:5,product_name:'Test',crop_name:'Mela'}],
  watering_logs:[{id:'b',completed:false,date:'2027-01-03'}],
  planting_batches:[{id:'d',sowing_date:'2027-01-01',transplanting_date:'2027-02-04',field_row_id:'f'}],
  harvest_logs:[{id:'c',harvest_date:'2027-01-02',field_row_id:'f',plant_name:'Mela'},{id:'e',harvest_date:'2027-01-04',field_row_id:'f',plant_name:'Mela'},{id:'x',harvest_date:'2027-01-02',field_row_id:'other'}]
})
test('completed events by campaign, parcel and date',()=>{
  assert.deepEqual(campaignView(rows,2027,'p').map(e=>e.sourceId),['d','c','e','d'])
  assert.deepEqual(campaignView(rows,2026).map(e=>e.sourceId),['a'])
})
test('PHI considers previous year, excludes deadline and other rows',()=>{
  const warnings=harvestWarnings(rows,2027)
  assert.equal(warnings.length,1)
  assert.equal(warnings[0].harvest.sourceId,'c')
})
test('historical treatment never takes the current parcel of an unrelated row',()=>{
  const [entry]=buildEntries({treatment_register:[{id:'t',treatment_date:'2027-04-04',field_row_id:'f'}],farm_parcels:[{id:'p',name:'Est',field_row_id:'f'}]})
  assert.equal(entry.parcelId,'')
})
