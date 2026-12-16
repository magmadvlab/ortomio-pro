import test from 'node:test'
import assert from 'node:assert/strict'
import {harvestReview, retentionReview} from '../../services/registrationReminders'
import type {NotebookData,NotebookRow} from '../../services/campaignNotebookService'

test('T14b distingue le raccolte successive e l’annotazione dalla previsione',()=>{
  const row:NotebookRow={treatment_date:'2026-06-02',production_unit_ids:['p'],crop_name:'Mais',
    book_detail:{medium:'carta',firstNote:'2026-06-12'} as unknown as string}
  const data:NotebookData={notebook_operation_records:['18','10','01'].map(day=>({
    operation:'Raccolte',occurred_on:'2026-06-'+day,id:day,parcel_ids:['p'],details:{},operator_ids:[],equipment_ids:[],notes:''
  }))}
  const messages=harvestReview(row,data).join(' ')
  assert.match(messages,/10\/06\/2026/)
  assert.match(messages,/18\/06\/2026/)
  assert.doesNotMatch(messages,/01\/06\/2026/)
  assert.ok(harvestReview({...row,production_unit_ids:['other']},data).every(m=>!m.includes('10/06')))
  assert.match(harvestReview(row,{}).join(' '),/da verificare/)
  assert.equal(harvestReview({...row,book_detail:undefined,created_at:'2026-06-02'},data).length,0)
})
test('T14d la scadenza apre il riesame senza eliminare dati',()=>{
  assert.equal(retentionReview(2026,'2029-12-31').review,false)
  assert.equal(retentionReview(2026,'2030-01-01').review,true)
})
