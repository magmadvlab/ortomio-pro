import assert from 'node:assert/strict'
import { roleReminders } from '../services/notebookChecks'
import { evidenceIndex } from '../services/notebookEvidenceIndex'
import { inspectionTarget, targetHref } from '../services/notebookDirectory'

for (const [role,pattern] of Object.entries({
  CAA:/ASL/, Delegato:/delega scritta/, Utilizzatore:/fine anno/, Cooperativa:/legale rappresentante/,
  'Terzista con modulo':/modulo/, 'Terzista con controfirma':/controfirma/,
})) {
  const advice=roleReminders({recordRole:role,signing:'solo testo'})
  assert.match(advice.join(' '),pattern)
  if(role.startsWith('Terzista'))assert.match(advice.join(' '),/committente/)
}
const id=crypto.randomUUID(),old=crypto.randomUUID()
const target=inspectionTarget({id,date:'2026-01-03',parcel:'A',finding:'Da ricontrollare'})
assert.match(targetHref('g',2026,target,[])!,/ispezioni/)
const doc={id:crypto.randomUUID(),category:'Analisi',sha256:'f'.repeat(64),supersedes:null,createdAt:'2026-01-05T00:00:00Z'}
const result=evidenceIndex({
  inspections:[{id,date:'2026-01-03',finding:'Da ricontrollare',notes:'prova',parcel:'A'}, {id:old,date:'2025-01-03',finding:'x',notes:'x',parcel:''}],
  links:[{...target,document:doc},{...target,target_id:old,document:doc},{...target,target_table:'notebook_operation_records',target_id:'op',event_kind:'Operazione',document:doc}],
},[{sourceTable:'notebook_operation_records',sourceId:'op',kind:'Operazione'}],{from:'2026-01-01'})
assert.equal(result.inspections.length,1)
assert.equal(result.links.length,2)
assert.equal(result.documents.length,1)
assert.equal(result.documents[0].sha256,doc.sha256)
console.log('OK · ruoli, ispezioni, collegamenti e periodi')
