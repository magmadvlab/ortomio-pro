import test from 'node:test'
import assert from 'node:assert/strict'
import { eppoCandidates, resolveEppo } from '../../data/eppoCrops'
import { latestBbch, missingTreatmentFields } from '../../services/treatmentCompletenessService'

test('EPPO resolves only a unique crop', () => {
  assert.equal(resolveEppo('Pomodoro datterino'), 'LYPES')
  assert.equal(resolveEppo('patata dolce'), 'IPOBA')
  assert.equal(resolveEppo('alchechengi'), undefined)
  assert.ok(eppoCandidates('cavolo').length > 1)
  assert.equal(resolveEppo('ignoto'), undefined)
})
test('BBCH prefers recent matching observations, including zero, excluding future dates', () => {
  const values = ['2026-11-23','2026-11-24','2026-12-09'].map((observedAt,i) => ({observedAt,bbchCode: ['20','00','90'][i],fieldRowId:'r'}))
  assert.equal(latestBbch(values,'2026-12-08','r'),0)
  assert.equal(latestBbch(values,'2026-12-08','other'),undefined)
  assert.equal(latestBbch(values.slice(0,1),'2026-12-08','r'),undefined)
  assert.equal(latestBbch([{observedAt:'2026-12-08',plantId:'p',bbchCode:'09'}],'2026-12-08',undefined,['p']),9)
})
test('one warning for each missing field, BBCH optional', () => {
  const row = {eppo_code:'LYPES',registration_number:'123',dosage:1,dosage_unit:'kg',operator_name:'A',treatment_date:'2026-12-08',application_time:'00:00',area_treated:1,target_pest:'Test'}
  assert.deepEqual(missingTreatmentFields(row),[])
  for (const key of Object.keys(row)) assert.equal(missingTreatmentFields({...row,[key]:null}).length,1,key)
  assert.equal(missingTreatmentFields({...row,dosage:0}).length,1)
})
