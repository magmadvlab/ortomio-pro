import test from 'node:test'
import assert from 'node:assert/strict'
import { groupCadastralRotations, saveRotationSelection } from '../../services/cadastralRotations'
import type { ProductionCycle } from '../../services/productionCycleRegister'

const cycle=(id:string,parcel:string,start:string):ProductionCycle=>({
  id,parcel,year:2026,area:1,flags:[],fields:{name:id,crop:id,start,end:start},
})
const plots=[
  {id:'a',belfiore_code:'H501',sheet:'02',parcel:'9',census_section:'A',subparcel:'1'},
  {id:'b',belfiore_code:'H501',sheet:'02',parcel:'9',census_section:'A',subparcel:'2'},
  {id:'c',belfiore_code:'F205',sheet:'02',parcel:'9'},
]
test('il raggruppamento conserva il comune e combina i subalterni solo su richiesta',()=>{
  const early=cycle('frumento','a','2026-03-01')
  const rows=[cycle('pomodoro','b','2026-05-01'),early,early,cycle('lattuga','c','2026-05-01'),cycle('patata','missing','2026-06-01')]
  assert.equal(groupCadastralRotations(rows,plots,false).rotations.length,3)
  const {rotations,unmatched}=groupCadastralRotations(rows,plots,true)
  assert.equal(rotations.length,2)
  assert.deepEqual(rotations[0].phases.map(row=>row.crop),['frumento','pomodoro'])
  assert.deepEqual(unmatched,['patata'])
})

test('una seconda conferma sostituisce la selezione corrispondente senza duplicarla',()=>{
  const draft={year:'2026',parcel:'',ignoreParts:false,filters:{},rotations:[]}
  const other={...draft,year:'2025'}
  const result=saveRotationSelection([draft,other],draft)
  assert.deepEqual(result,[other,draft])
  assert.equal(saveRotationSelection(result,{...draft,ignoreParts:true}).length,3)
})
