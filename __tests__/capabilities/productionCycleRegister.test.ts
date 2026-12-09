import test from 'node:test'
import assert from 'node:assert/strict'
import { cyclesForDate, deliverySites, productionCycleKey, readProductionCycles, requireCycleCoverage, type ProductionCycle } from '../../services/productionCycleRegister'

const cycle:ProductionCycle={id:'a',parcel:'campo',year:2026,area:1,flags:[],
  fields:{start:'2026-03-01',end:'2026-06-30',destination:' Cooperativa Alfa '}}

test('date estreme incluse, periodo scoperto bloccato e campi storici compatibili',()=>{
  const next={...cycle,id:'b',fields:{...cycle.fields,start:'2026-09-01',end:'2027-01-31'}}
  const restored=readProductionCycles(JSON.stringify([cycle,next]))
  assert.deepEqual(cyclesForDate(restored,'campo','2026-03-01'),[cycle])
  assert.doesNotThrow(()=>requireCycleCoverage(restored,['campo','campo storico'],'2026-06-30'))
  assert.doesNotThrow(()=>requireCycleCoverage(restored,['campo'],'2027-01-01'))
  assert.throws(()=>requireCycleCoverage(restored,['altro','campo'],'2026-08-01'),/fuori dal periodo/)
  assert.throws(()=>readProductionCycles('[null]'))
  assert.notEqual(productionCycleKey('a','1'),productionCycleKey('b','1'))
})

test('le sedi salvate restano riutilizzabili e i nomi equivalenti non si duplicano',()=>{
  assert.deepEqual(deliverySites([cycle],['cooperativa alfa','Sede Beta']),['Cooperativa Alfa','Sede Beta'])
  assert.deepEqual(deliverySites([],['Sede Beta']),['Sede Beta'])
})
