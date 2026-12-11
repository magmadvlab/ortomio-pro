import test from 'node:test'
import assert from 'node:assert/strict'
import type {NotebookEntry} from '../../services/campaignNotebookService'
import {notebookNitrateControl} from '../../services/notebookNitrateControl'
const base:NotebookEntry={kind:'Concimazione',date:'2025-01-01',sourceTable:'fertilizer_application_logs',sourceId:'one',parcelId:'A',parcel:'Campo',crop:'',warnings:[],title:'Concimazione',
  details:{fertilizer_type:'manure',dosage:100,dosage_unit:'kg',nitrogen_n:5,area_applied:1000}}
test('Azoto storico e passaggi parziali con sovrapposizione ignota',()=>{
  const [plot]=notebookNitrateControl([base,base,{...base,sourceId:'two'},{...base,sourceId:'void',details:{...base.details,voided_at:'oggi'}}])
  assert.equal(plot.kg,10)
  assert.equal(plot.passes.length,2)
  assert.equal(plot.kgPerHa,null)
  assert.equal(plot.area,null)
})
test('Il titolo N misurato a zero è distinguibile da quello assente',()=>{
  const run=(nitrogen_n:number|null)=>notebookNitrateControl([{...base,details:{...base.details,nitrogen_n}}])[0]
  assert.equal(run(0).kgPerHa,0)
  assert.equal(run(null).kgPerHa,null)
  assert.equal(run(null).hasKnown,false)
})
test('Concimazione su più campi con ripartizione mancante',()=>{
  const multi={...base,sourceId:'multi',parcelId:'',productionUnits:[{id:'A',name:'Campo'},{id:'B',name:'Sud'}]}
  const [a,b]=notebookNitrateControl([base,multi])
  assert.equal(a.kg,5)
  assert.equal(b.hasKnown,false)
  assert.equal(a.kgPerHa,null)
  assert.equal(b.kgPerHa,null)
  assert.equal(notebookNitrateControl([multi],'B').length,1)
  assert.equal(notebookNitrateControl([{...base,details:{...base.details,fertilizer_type:'organic'}}]).length,0)
})
