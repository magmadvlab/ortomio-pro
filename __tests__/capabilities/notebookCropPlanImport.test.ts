import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cropPlanColumns, readCropPlan } from '../../services/notebookCropPlanImport'

const columns = cropPlanColumns.join(';') + '\n'
const row = 'campo-1;Ciclo 1;C1;Mais;;2026-03-01;2026-09-10;1,25'
const allowed = new Set(['campo-1'])

test('importa il modello del piano e conserva superficie e periodo', () => {
  const [cycle] = readCropPlan('\uFEFF' + columns + row, allowed)
  assert.equal(cycle.area,1.25)
  assert.equal(cycle.start,'2026-03-01')
  assert.equal(cycle.crop,'Mais')
})

test('rifiuta date impossibili, superfici ambigue e appezzamenti estranei', () => {
  for (const invalid of [row.replace('03-01','02-30'), row.replace('1,25','0x10'), row.replace('campo-1','campo-2')]) {
    assert.throws(() => readCropPlan(columns + invalid,allowed), /Riga 2/)
  }
})

import {readGraphicPlan} from '../../services/notebookCropPlanImport'
import {functionalStatus} from '../../services/notebookResource'

test('GeoJSON misura al netto dei fori e rifiuta duplicati e appezzamenti esterni',()=>{
  const shell=[[11,44],[11.001,44],[11.001,44.001],[11,44.001],[11,44]]
  const hole=shell.map(([x,y])=>[11.00025+(x-11)/2,44.00025+(y-44)/2])
  const feature={type:'Feature',geometry:{type:'Polygon',coordinates:[shell,hole]},
    properties:{id_appezzamento:'campo-1',nome_unita:'Prova; Nord',coltura:'Vite',inizio:'2026-03-01',fine:'2026-09-10'}}
  const doc=(...features:unknown[])=>JSON.stringify({type:'FeatureCollection',features})
  const [r]=readGraphicPlan(doc(feature),allowed)
  assert.ok(r.area>0.65&&r.area<0.68)
  assert.equal(r.name,'Prova; Nord')
  assert.throws(()=>readGraphicPlan(doc(feature),new Set()))
  assert.throws(()=>readGraphicPlan(doc(feature,feature),allowed))
  feature.geometry.coordinates=[[shell[0],shell[2],shell[1],shell[3],shell[0]]]
  assert.throws(()=>readGraphicPlan(doc(feature),allowed))
})
test('Il controllo funzionale non deriva dalla taratura',()=>{
  const status=(d?:string)=>functionalStatus(d,'2026-12-14')
  assert.match(status(),/verificare/)
  assert.match(status('2026-12-13'),/Scaduto/)
  assert.match(status('2026-12-14'),/oggi/)
  assert.match(status('2026-12-15'),/Scade il/)
})
