import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PlantRowSyncService} from '../../services/plantRowSyncService'
import {createUnifiedOperationsService} from '../../services/unifiedOperationsService'
import {createBulkOperation} from '../../services/plantOperationsService'
import {plantBalance,unmatchedRowEvents,type BalanceEntry} from '../../services/plantBalance'

async function run(kind:'watering'|'fertilizer'|'treatment', details:Record<string,unknown>, missing=false) {
  const plants=['a','b','b','c','a'].map((fieldRowId,i)=>({
    gardenId:'g',fieldRowId,id:String(i),positionInRow:i===2?2:1,status:i===4?'dead':'healthy'
  }))
  const rows=['a','b','c'].map(id=>({id,gardenId:'g',zoneId:id==='c'?'other':'z',lengthMeters:10,plantSpacing:30}))
  const log={gardenId:'g',zoneId:'z',...details}
  const writes:(BalanceEntry & {plantId:string;quantity:number;unit:string;notes:string})[]=[]
  const service=new PlantRowSyncService({
    getIndividualPlants:async()=>plants,getFieldRows:async()=>rows,
    getFieldRow:async(id:string)=>missing&&id==='b'?null:rows.find(r=>r.id===id),
    getWateringLog:async()=>log,getFertilizerApplicationLog:async()=>log,getTreatment:async()=>log,
    createPlantOperation:async(o:typeof writes[number])=>{writes.push(o);return {id:o.plantId}}
  } as unknown as ConstructorParameters<typeof PlantRowSyncService>[0])
  const result=await service.syncRowOperationToPlants(kind,'event')
  return {writes,result,total:writes.reduce((n,w)=>n+Math.round(w.quantity*1000),0)/1000}
}
for(const durationMinutes of [0,30])test('100 L remain 100 across two rows, duration '+durationMinutes,async()=>{
  const {writes,total}=await run('watering',{litersApplied:100,durationMinutes})
  assert.equal(total,100)
  assert.deepEqual(writes.map(r=>r.plantId).sort(),['0','1','2'])
})
test('unavailable row, absent scope or missing conversion base prevents incorrect shares',async()=>{
  for(const sample of [await run('watering',{litersApplied:100},true),await run('watering',{litersApplied:100,zoneId:null}),
    await run('treatment',{dosage:2,dosage_unit:'L/ha'}),await run('fertilizer',{dosageAmount:5,dosageUnit:'kg/ha'})]){
    assert.equal(sample.writes.length,0)
    assert.ok(sample.result.errors.length)
  }
})
test('product shares are absolute amounts, not rates',async()=>{
  const fertilizer=await run('fertilizer',{dosageAmount:10,dosageUnit:'kg'})
  assert.equal(fertilizer.total,10)
  const treatment=await run('treatment',{dosage:2,dosage_unit:'L/ha',area_treated:5000})
  assert.equal(treatment.total,1)
  assert.ok(treatment.writes.every(r=>r.unit==='L'))
})
test('garden irrigation creates a single original',async()=>{
  const rows:number[]=[]
  const service=createUnifiedOperationsService({
    getGardenRows:async()=>[],getFieldRows:async()=>[{id:'a'},{id:'b'}],
    createWateringLog:async(o:{litersApplied:number;durationMinutes:number})=>{assert.equal(o.durationMinutes,0);rows.push(o.litersApplied);return {id:'log'}}
  } as unknown as Parameters<typeof createUnifiedOperationsService>[0])
  await service.executeUnifiedOperation({level:'garden',gardenId:'g',irrigationZoneId:'z',quantity:100,operationDate:'2026-12-01',
    operationType:'watering',propagateToPlants:false})
  assert.deepEqual(rows,[100])
})
test('nutrients follow split product and unknown grades remain unknown',async()=>{
  const {writes}=await run('fertilizer',{dosageAmount:10,dosageUnit:'kg',npk:{n:5,p:0}})
  const totals=plantBalance(writes.map(r=>({...r,id:r.plantId})))
  assert.equal(totals.npk[0].kg,0.5)
  assert.equal(totals.npk[1].kg,0)
  assert.equal(totals.npk[2].kg,null)
})
test('a linked original is not counted twice and periods separate manual and derived entries',()=>{
  const parent={parentOperationTable:'watering_logs',parentOperationId:'water-1'}
  const entry:BalanceEntry={id:'a',operationType:'watering',unit:'L',quantity:1,operationDate:'2026-12-30'}
  const share:BalanceEntry={...entry,...parent,id:'b',quantity:2,sourceType:'orchestrator_sync',operationDate:'2027-01-02'}
  assert.deepEqual(unmatchedRowEvents([share],[parent]),[])
  const entries=[entry,entry,share,{...entry,id:'c',isFieldRowOperation:true,quantity:100}]
  assert.deepEqual(plantBalance(entries,'2026-11-01','2027-10-31').groups.map(g=>g.amount),[1,2])
  assert.equal(plantBalance(entries,'2027-01-01').groups.length,1)
})
test('explicit selection never spreads outside the selected plants or an incomplete job',async()=>{
  const selected=await run('watering',{plantIds:['0','2'],litersApplied:10})
  assert.deepEqual(selected.writes.map(w=>w.plantId),['0','2'])
  assert.equal(selected.total,10)
  for(const scope of [{plantIds:['0','3']},{plantsAffected:1},{completed:false}]){
    assert.equal((await run('watering',{...scope,litersApplied:10})).writes.length,0)
  }
})
test('duration alone cannot invent a flow without equipment data',async()=>{
  const sample=await run('watering',{durationMinutes:30})
  assert.equal(sample.writes.length,0)
  assert.ok(sample.result.errors.length)
})
test('two bulk actions on the same day survive a retry',async()=>{
  const ids=new Map()
  const provider={createPlantOperation:async(o:Record<string,unknown>)=>{
    const row={...o,id:o.idempotencyKey}
    ids.set(row.id,row)
    return row
  },getPlantOperations:async()=>[...ids.values()]}
  const action={operationDate:'2026-12-01',operationType:'watering' as const,plantIds:['p1'],quantityPerPlant:1,unit:'L'}
  for(const executionId of ['first','second','second']){
    const result=await createBulkOperation(provider as unknown as Parameters<typeof createBulkOperation>[0],'g',{...action,executionId})
    assert.equal(result.success,true)
  }
  assert.equal(ids.size,2)
})

test('selezione parziale e quantità per pianta mantengono significati distinti', async () => {
  const values:number[]=[]
  const service=createUnifiedOperationsService({
    createPlantOperation:async (op:{quantity:number;plantId:string})=>{
      values.push(op.quantity)
      return {id:op.plantId}
    }
  } as unknown as Parameters<typeof createUnifiedOperationsService>[0])
  const request={level:'plant',gardenId:'g',plantIds:['p1','p2','p3','p3'],operationType:'watering',
    operationDate:'2026-12-01',quantity:100,unit:'L'} as const
  for(const quantityScope of ['selection','plant'] as const){
    const result=await service.executeUnifiedOperation({...request,plantIds:[...request.plantIds],quantityScope})
    assert.ok(result.success,JSON.stringify(result))
    assert.equal(values.length,3)
    assert.equal(values.reduce((n,v)=>n+Math.round(v*1000),0),quantityScope==='selection'?100000:300000)
    values.length=0
  }
})
