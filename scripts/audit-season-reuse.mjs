// Diagnostica locale con dati sintetici. Nessuna connessione al database.
import assert from 'node:assert/strict'
import {buildEntries, campaignView, harvestWarnings} from '../services/campaignNotebookService.ts'
import {campaignPeriod} from '../services/notebookCampaign.ts'
import {getPlantOperationStats} from '../services/plantOperationsService.ts'
import {FieldRowPredictiveService} from '../services/fieldRowPredictiveService.ts'

const before='2026-10-30', after='2026-11-02'
const period=campaignPeriod(2027,'11-01')
const base={field_row_id:'A',crop_name:'Pomodoro'}
const entries=buildEntries({
  watering_logs:[{...base,id:'w',date:before,completed:true,liters_applied:16}],
  fertilizer_application_logs:[{...base,id:'f',application_date:before,fertilizer_name:'N'}],
  treatment_register:[{...base,id:'t',treatment_date:before,product_name:'Prova',pre_harvest_interval_days:7}],
  harvest_logs:['A','B'].map(id=>({id,field_row_id:id,harvest_date:after,crop_name:'Lattuga',quantity:1,unit:'kg'}))
})
assert.equal(campaignView(entries,2026,'',campaignPeriod(2026,'11-01')).length,3)
assert.equal(campaignView(entries,2027,'',period).length,2)
const warnings=harvestWarnings(entries,2027,'',period)
assert.deepEqual(warnings.map(w=>[w.harvest.sourceId,w.days]),[['A',3]])
console.log('Campo: 3 operazioni precedenti, 2 raccolte successive. Avviso solo su A anche cambiando coltura.')
const histories={perenne:[after,before,before,before],nuova:[]}
const storage={getPlantOperations:async id=>histories[id].map((date,i)=>({operationDate:date,operationType:['watering','watering','fertilization','treatment'][i]}))}
for(const [id,from,to,n] of [['perenne',undefined,undefined,4],['perenne',period.from,period.to,1],['nuova',undefined,undefined,0]]){
  assert.equal((await getPlantOperationStats(storage,id,from,to)).totalOperations,n)
}
console.log('Pianta: 4 operazioni totali, 1 nella nuova campagna, 0 sul nuovo ID (archivio simulato).')
const ago=n=>new Date(Date.now()-86400000*n).toISOString().slice(0,10)
const service=new FieldRowPredictiveService({})
const row={id:'A',plantedDate:ago(1),irrigationConfig:{},cultivar:'Lattuga'}
const check=ops=>service.analyzeHealthStatus(row,[],ops,{garden:{}},{plantingAgeDays:1},null,{})
const old=[{type:'irrigation',date:ago(3),completed:true},{type:'fertilization',application_date:ago(12)}]
const empty=await check([])
const prior=await check(old)
const treated=await check([...old,{type:'treatment',application_date:ago(2)}])
console.log('Filare con nuovo impianto',JSON.stringify([empty,prior,treated]))
import {PlantRowSyncService} from '../services/plantRowSyncService.ts'
const scope={gardenId:'G',fieldRowId:'A'}
const rejected=[]
for(const type of ['watering','fertilizer','treatment']){
  const shares=[]
  const sync=new PlantRowSyncService({
    getWateringLog:async()=>({...scope,date:before,completed:true,litersApplied:16}),
    getFertilizerApplicationLog:async()=>({...scope,applicationDate:before,dosage:2,dosageUnit:'kg'}),
    getTreatment:async()=>({...scope,treatment_date:before,dosage:2,dosage_unit:'kg'}),
    getAllocationPlants:async()=>[{...scope,id:'nuova',plantingDate:after,plantedDate:after,status:'active',positionInRow:1}],
    getFieldRow:async()=>({...row,gardenId:'G',plantCount:1,lengthMeters:1,plantedDate:after}),
    createPlantOperation:async()=>{throw Error("unexpected fallback")},
    savePlantShares:async(g,t,id,list)=>{shares.push(...list);return list.map(s=>s.plantId)}
  })
  const result=await sync.syncRowOperationToPlants(type,'storico')
  if(!shares.length && result.errors.some(e=>/presenza|impianto/.test(e)))rejected.push(type)
  console.log(type,shares.map(s=>[s.plantId,s.operationDate]),result.errors)
}

assert.deepEqual(rejected,['watering','fertilizer','treatment'])
assert.deepEqual(prior.mainIssues,empty.mainIssues)
assert.deepEqual(treated.mainIssues,empty.mainIssues)
const fresh=await check([{type:'irrigation',date:ago(0),completed:true}])
assert.ok(!fresh.mainIssues.includes('Irrigazione non recente'))
assert.ok(fresh.mainIssues.includes('Fertilizzazione non recente'))
for(const op of [
  {type:'irrigation',date:ago(0),completed:false},
  {type:'irrigation',date:ago(-2),completed:true},
  {type:'fertilization',application_date:ago(0),status:'planned'},
  {type:'fertilization',application_date:ago(0),voided_at:ago(0)}
])assert.deepEqual((await check([op])).mainIssues,empty.mainIssues)
console.log('PASS cambio di una sola evidenza, bozze, interventi futuri e annullati')
