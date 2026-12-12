import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lineFlow,rowGeometry,waterPlan,suitableProducts,fertilizerAmount} from '../../services/rowAdvice'
import type {FieldRow} from '../../types/fieldRow'
import type {FertilizerProduct} from '../../types/nutrition'

const row={id:'a',lengthMeters:10,rowWidthMeters:1,plantSpacing:50,
  irrigationLine:{pipeDiameterMm:16}} as FieldRow

test('Diametro senza velocità insufficiente, portata misurata prioritaria',()=>{
  assert.equal(lineFlow(row),null)
  assert.equal(Math.round(lineFlow(row,undefined,0,1)!.lph),724)
  assert.equal(lineFlow(row,undefined,40,1)?.lph,40)
  assert.equal(lineFlow(row,{rowIds:['a','b'],flowRateLph:100} as never),null)
})
test('Stima dal sesto senza censimento, deduzione dei litri e perdite',()=>{
  assert.equal(rowGeometry(row).count,20)
  assert.deepEqual(waterPlan(10,2,100,0,40,20),{target:20,minutes:30,perPlant:1})
  assert.equal(waterPlan(10,2,80,5,40,20)?.target,20)
  assert.equal(waterPlan(10,2,100,22,40,20)?.minutes,0)
  assert.equal(waterPlan(10,2,100,0,0,20)?.minutes,null)
  assert.equal(waterPlan(10,2,101,0,40,20),null)
})
test('Titolo, validità, superficie e miscela limitano la proposta',()=>{
  const p={name:'N',nitrogenPercentage:8,recommendedDosage:10,dosageUnit:'g_per_sqm',applicationMethod:'soil'} as FertilizerProduct
  assert.deepEqual(suitableProducts([p,{...p,expiryDate:'2026-01-01'}],'N','2026-12-12'),[p])
  assert.deepEqual(suitableProducts([p],'K','2026-12-12'),[])
  assert.deepEqual(fertilizerAmount(p,30),{value:0.3,unit:'kg'})
  assert.deepEqual(fertilizerAmount({...p,dosageUnit:'l_per_ha'},30),{value:0.03,unit:'L'})
  const liquid={...p,dosageUnit:'ml_per_liter'} as const
  assert.equal(fertilizerAmount(liquid,30),null)
  assert.deepEqual(fertilizerAmount(liquid,30,20),{value:0.2,unit:'L'})
})
test('Portata di un impianto dedicato da erogatori o configurazione lineare',()=>{
  assert.equal(lineFlow(row,undefined,0,0,{id:'s',emitterConfig:{count:5,flowRateLh:3}} as never)?.lph,15)
  assert.equal(lineFlow({...row,irrigationLine:{flowRatePerMeterLph:4} as never})?.lph,40)
})
