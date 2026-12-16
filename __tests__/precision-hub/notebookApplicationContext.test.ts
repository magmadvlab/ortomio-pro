import {test} from 'node:test'
import assert from 'node:assert/strict'
import {missingTreatmentKeys,plannerTreatmentFields} from '../../services/treatmentCompletenessService'
import {isDocumentableHistory} from '../../services/ministryCatalog'

test('T08 · situazione e orario documentati, senza valori inventati',()=>{
 const missing=missingTreatmentKeys(plannerTreatmentFields({useType:'ambiente_chiuso',applicationContext:{situation:'Deposito 2'}}),true)
 assert.ok(!missing.includes('eppo_code'))
 for(const reason of ['','Verifica etichetta']){
   const keys=missingTreatmentKeys(plannerTreatmentFields({useType:'superfici',applicationContext:{time:'na',reason}}),true)
   assert.equal(keys.includes('application_time'),!reason)
 }
})
test('T02 · la dichiarazione storica richiede una data compatibile e la sostanza',()=>{
 const p={name:'Test',registration_number:'000001',active_ingredient:'Test',authorization_expires:'2026-03-01',status:'Scaduto',revoked_from:null,source_date:'2026-04-04'}
 const today='2026-04-04'
 assert.ok(isDocumentableHistory(p,'2026-02-01',today))
 assert.ok(!isDocumentableHistory({...p,active_ingredient:null},'2026-02-01',today))
 assert.ok(!isDocumentableHistory(p,'2026-03-02',today))
})
