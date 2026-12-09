import test from 'node:test'
import assert from 'node:assert/strict'
import { validateCadastralParcel, readCadastre, type CadastralParcel } from '../../services/notebookCadastre'
import type { ProductionCycle } from '../../services/productionCycleRegister'

const cycle=(id:string,start:string,end:string):ProductionCycle=>({id,parcel:'campo',year:2026,area:2,fields:{start,end},flags:[]})
const first=cycle('a','2026-01-01','2026-05-01')
const later=cycle('b','2026-06-01','2026-08-01')
const simultaneous=cycle('c','2026-01-01','2026-04-01')
const row:CadastralParcel={id:'one',municipality:'Roma',belfiore:'H501',section:'',sheet:'02',number:'9',subparcel:'',area:2,
  allocations:[{cycleId:'a',area:1.5},{cycleId:'b',area:1.5}]}

test('la superficie catastale resta distinta dalle assegnazioni di cicli successivi',()=>{
  const saved=validateCadastralParcel(row,[],[first,later])
  assert.deepEqual(readCadastre(JSON.stringify([saved])),[row])
  assert.throws(()=>validateCadastralParcel({...row,allocations:[{cycleId:'a',area:1.5},{cycleId:'c',area:1.5}]},[],[first,simultaneous]),/contemporanee/)
})
test('convalida identità catastale e superficie complessiva della stessa unità',()=>{
  assert.throws(()=>validateCadastralParcel({...row,id:'two',sheet:'2'},[row],[first,later]),/già presente/)
  assert.throws(()=>validateCadastralParcel({...row,id:'two',number:'10'},[row],[first,later]),/superficie coltivata/)
})
