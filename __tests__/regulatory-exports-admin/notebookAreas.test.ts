import test from 'node:test'
import assert from 'node:assert/strict'
import {notebookAreaReport} from '../../services/notebookAreaReport'

const row={sourceTable:'notebook_operation_records',sourceId:'a',kind:'Irrigazione',parcelId:'plot',areaSqm:10000,wholeParcel:true}
test('due passaggi interi sullo stesso ettaro: due lavorati e uno di terreno',()=>{
  const report=notebookAreaReport([row,row,{...row,sourceId:'b'},{...row,sourceId:'c',voidedAt:'2026-03-01'}])
  assert.equal(report?.rows[0][3],'2 ha · 2 interventi con superficie registrata')
  assert.equal(report?.rows[1][3],'1 ha')
})
test('superfici parziali e aggregate non vengono attribuite arbitrariamente',()=>{
  const half={...row,areaSqm:5000,wholeParcel:false}
  const partial=notebookAreaReport([half,{...half,sourceId:'b'}])
  assert.equal(partial?.rows[0][3],'1 ha · 2 interventi con superficie registrata')
  assert.match(partial!.rows[1][3],/Non determinabile/)
  assert.equal(notebookAreaReport([half,{...half,sourceId:'b',parcelId:'plot2'}])?.rows[1][3],'1 ha')
  assert.match(notebookAreaReport([{...half,parcelId:''}])!.rows[1][3],/Non determinabile/)
  assert.equal(notebookAreaReport([{...row,areaSqm:null}]),null)
})
