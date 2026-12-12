// Run with ./node_modules/.bin/tsx scripts/audit-field-to-plant.mjs. No database or remote calls.
import assert from 'node:assert/strict'
import { PlantRowSyncService } from '../services/plantRowSyncService'
import { createUnifiedOperationsService } from '../services/unifiedOperationsService'
import { getAllMasterSheets } from '../data/plantMasterSheets'
import { getAllSpecializedMasterSheets } from '../data/specializedCropMasterSheets'
import { AGRONOMIC_CROP_PROFILES } from '../data/agronomicCropProfiles'
import { cropMechanicalWorksConfig } from '../data/cropMechanicalWork'

const sheets = [...getAllMasterSheets(), ...getAllSpecializedMasterSheets()]
console.table({schede:sheets.length, id:new Set(sheets.map(s=>s.id)).size,
  profili:AGRONOMIC_CROP_PROFILES.length, lavorazioni:cropMechanicalWorksConfig.length})
const manual=[]
const service=createUnifiedOperationsService({
  createPlantOperation:async operation=>{
    manual.push(operation)
    return {...operation,id:String(manual.length)}
  }
})
for (const [operationType,quantity,unit,productName] of [
  ['watering',4,'L'], ['fertilizing',25,'g','F1'], ['treatment',3,'ml','T1'], ['work',undefined,undefined,'Potatura']
]){
  const result=await service.executeUnifiedOperation({level:'plant',gardenId:'g',plantIds:['p1'],
    operationType,quantity,unit,productName,operationDate:'2026-12-10',sourceType:'manual',propagateToPlants:false})
  assert.equal(result.success,true,JSON.stringify(result.errors))
  assert.equal(manual.at(-1).plantId,'p1')
  assert.equal(manual.at(-1).operationType,operationType)
  assert.equal(manual.at(-1).quantity,quantity)
  assert.equal(manual.at(-1).productName,productName)
}
console.log('PASS quattro scritture individuali con provider sintetico')

const results=[]
for (const n of [1,2]) {
  const rows=Array.from({length:n},(_,i)=>({id:'r'+i,zoneId:'z',lengthMeters:10,plantSpacing:30}))
  const plants=rows.flatMap(r=>[1,2].map(positionInRow=>({id:r.id+positionInRow,fieldRowId:r.id,positionInRow})))
  for(const kind of ['watering','fertilizer','treatment','duration']){
    const operations=[]
    const source={zoneId:'z',gardenId:'g',litersApplied:100,durationMinutes:kind==='duration'?30:0,
      dosageAmount:10,dosageUnit:'kg',dosage:2,dosage_unit:'L/ha'}
    const sync=new PlantRowSyncService({
      getIndividualPlants:async()=>plants, getFieldRows:async()=>rows, getFieldRow:async id=>rows.find(r=>r.id===id),
      getWateringLog:async()=>source, getFertilizerApplicationLog:async()=>source, getTreatment:async()=>source,
      createPlantOperation:async o=>{operations.push(o);return {id:o.plantId}}
    })
    const result=await sync.syncRowOperationToPlants(kind==='duration'?'watering':kind,'op')
    if(kind==='treatment'){
      assert.equal(operations.length,0)
      assert.ok(result.errors.length)
    }else{
      assert.equal(result.success,true,JSON.stringify(result.errors))
      const ticks=operations.reduce((n,o)=>n+Math.round(o.quantity*1000),0)
      assert.equal(ticks,kind==='fertilizer'?10000:100000)
    }
    // Summing a rate is diagnostic only. It never gives a total quantity.
    results.push({filari:n,caso:kind,piante:operations.length,unita:operations[0]?.unit,
      sommaNumerica:operations.reduce((s,o)=>s+o.quantity,0),origine:operations[0]?.parentOperationTable})
  }
}
console.table(results)
