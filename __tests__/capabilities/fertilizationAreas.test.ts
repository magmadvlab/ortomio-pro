import test from 'node:test'
import assert from 'node:assert/strict'
import { readFertilizationAreas,validateFertilizationArea } from '../../services/fertilizationAreas'
import type { ProductionCycle } from '../../services/productionCycleRegister'

const cycle=(id:string,crop:string,variety:string):ProductionCycle=>({
  id,parcel:id,year:2026,area:1,flags:[],fields:{crop,variety},
})
const units=[cycle('a','pomodoro','A'),cycle('b','Pomodoro','B'),cycle('c','lattuga','C')]
const plans=[{id:'p1'}]
const area={id:'area',name:'Serre nord',soil:'Analisi A',irrigation:'A goccia',planId:'p1',unitIds:['a','b']}
test('l’area conserva riferimenti ai cicli e al piano comune anche con varietà diverse',()=>{
  const saved=validateFertilizationArea(area,[],units,plans)
  assert.deepEqual(readFertilizationAreas(JSON.stringify([saved])),[area])
})
test('blocca colture diverse, riferimenti mancanti e doppioni',()=>{
  assert.throws(()=>validateFertilizationArea({...area,unitIds:['a','c']},[],units,plans),/stessa coltura/)
  assert.throws(()=>validateFertilizationArea({...area,planId:'altro'},[],units,plans),/piano/)
  assert.throws(()=>validateFertilizationArea({...area,id:'copia'},[area],units,plans),/questo nome/)
})

test('un’area irrigua richiede programma, apporto massimo positivo e periodo',()=>{
  const draft={...area,soil:'',maximumWater:40,waterPeriod:'intervento' as const}
  const saved=validateFertilizationArea(draft,[],units,plans,'irrigation')
  assert.deepEqual(readFertilizationAreas(JSON.stringify([saved]),'irrigation'),[draft])
  assert.throws(()=>validateFertilizationArea({...draft,maximumWater:0},[],units,plans,'irrigation'),/apporto massimo/)
  assert.throws(()=>validateFertilizationArea({...draft,waterPeriod:undefined},[],units,plans,'irrigation'),/periodo/)
  assert.throws(()=>validateFertilizationArea({...draft,unitIds:['a','c']},[],units,plans,'irrigation'),/stessa coltura/)
})

test('il registro delle aree irrigue richiede una data valida nella campagna',()=>{
  const draft={...area,soil:'',maximumWater:40,waterPeriod:'campagna' as const}
  assert.throws(()=>validateFertilizationArea(draft,[],units,plans,'irrigation',2026),/data/)
  assert.throws(()=>validateFertilizationArea({...draft,effectiveOn:'2025-12-31'},[],units,plans,'irrigation',2026),/data/)
  assert.equal(validateFertilizationArea({...draft,effectiveOn:'2026-03-01'},[],units,plans,'irrigation',2026).effectiveOn,'2026-03-01')
})
