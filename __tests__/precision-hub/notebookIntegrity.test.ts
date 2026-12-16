import test from 'node:test'
import assert from 'node:assert/strict'
import {nutritionPages} from '../../services/nutritionPages'
import {matchesPlan,matchesTreatment,needsMixture} from '../../services/notebookTreatmentSearch'
import {conversionReview,reviewTreatments} from '../../services/notebookReview'
import {operationEntries} from '../../services/notebookOperationEntries'
import {buildEntries, harvestWarnings, type NotebookEntry, type NotebookRow} from '../../services/campaignNotebookService'
import {missingTreatmentKeys,plannerTreatmentFields} from '../../services/treatmentCompletenessService'
import {registerFields} from '../../services/notebookProfileChecks'
import {registrationReminders} from '../../services/registrationReminders'
import {checkSafetyInterval,getTreatmentHistory} from '../../services/treatmentRegistryService'
import type {NutritionTreatment} from '../../types/nutrition'

const row={id:'a',treatment_date:'2026-12-20',product_name:'Prova',active_ingredient:'Prima|Seconda',
  registration_number:'012768',operator_name:'Adele',target_pest:'Avversità',product_lot_code:'LOT-7',
  reason:'weed_control',bbch_stage:0}
const entry=buildEntries({treatment_register:[row]})[0]
function evidence(values:Record<string,string>, id='a'):NotebookEntry {
  return {...entry,sourceId:id,details:{...row,book_detail:values} as unknown as NotebookRow}
}

test('T01 · piano e registro ritrovano entrambe le sostanze e il numero con o senza zero',()=>{
  const plan={productName:'Prova',treatmentType:'weed_control'} as NutritionTreatment
  for(const key of ['012768','12768','seconda','PRIMA','  avversita ','lot-7','infestanti','Adele']){
    assert.ok(matchesPlan(plan,key,row),key)
    assert.ok(matchesTreatment(entry,key),key)
  }
  assert.equal(matchesPlan(plan,'127680',row),false)
})
test('T13 · tutte le pagine, anche se il servizio limita la dimensione, oppure errore esplicito',async()=>{
  const records=Array.from({length:1001},(_,id)=>({id:String(id)}))
  const rows=await nutritionPages(async start=>({data:records.slice(start,start+99),error:null,count:records.length}))
  assert.deepEqual(rows,records)
  await assert.rejects(nutritionPages(async()=>({data:[],error:null,count:1})),/incompleto/)
  await assert.rejects(nutritionPages(async()=>({data:[records[0]],error:null,count:2})),/cambiato/)
})
test('T03 · due prodotti collegati contano una volta, stessa ora senza codice resta distinta',()=>{
  const a=evidence({workCode:'X'}), b=evidence({workCode:'X'},'b')
  assert.equal(reviewTreatments([a,b],[]).workCount,1)
  assert.equal(reviewTreatments([a,{...b,date:'2026-12-21'}],[]).workCount,2)
  assert.equal(reviewTreatments([entry,{...entry,sourceId:'b'}],[]).workCount,2)
})
test('T06 · il nome del campo e la coltura storici sono conservati',()=>{
  const [op]=operationEntries({farm_parcels:[{id:'p',name:'Nuovo'}],notebook_operation_records:[
    {id:'x',operation:'Semine',occurred_on:'2026-03-01',operator_ids:[],equipment_ids:[],notes:'',details:{},
      parcel_ids:['p'],recorded_context:[{id:'p',name:'Prima',crop:'Mais',cycleId:'cy',farmId:'f',farmName:'A',cuaa:'c'}]}]})
  assert.equal(op.parcel,'Prima')
  assert.equal(op.crop,'Mais')
  assert.deepEqual(op.details.recorded_cycles,['cy'])
})
test('T07 e T08 · dose per litro, BBCH zero e basi di misura differenti',()=>{
  assert.equal(needsMixture('ml_per_liter',null),true)
  assert.equal(needsMixture('ml_per_liter',5),false)
  for(const useType of ['sementi','ambiente_chiuso','superfici']){
    const missing=missingTreatmentKeys(plannerTreatmentFields({useType}),true)
    assert.equal(missing.includes('area_treated'),useType==='superfici')
    assert.equal(missing.includes('application_time'),useType==='superfici')
  }
  assert.equal(registerFields([entry],'Trattamenti')[0].conditional.includes('BBCH'),false)
})
test('T09 · intervallo mancante non equivale a zero giorni',async()=>{
  const storage={getTreatments:async()=>[null,0].map(days=>({...row,pre_harvest_interval_days:days}))}
  const [unknown,zero]=await getTreatmentHistory(storage as unknown as Parameters<typeof getTreatmentHistory>[0],'g')
  assert.equal(unknown.safetyIntervalEndDate,null)
  assert.equal(checkSafetyInterval(unknown),null)
  assert.equal(checkSafetyInterval(zero,new Date('2026-12-21')),false)
})
test('T14 · conversione e prima annotazione sono indipendenti',()=>{
  const paper=evidence({medium:'carta'})
  assert.deepEqual(conversionReview(paper),{status:'Da convertire',deadline:'2026-12-31'})
  assert.equal(conversionReview({...paper,date:'2027-01-02'}).deadline,'2027-02-01')
  assert.equal(conversionReview(evidence({medium:'carta',converted:'2027-01-02'})).status,'Conversione tardiva')
  const [warning]=registrationReminders([{id:'plan',garden_id:'g',status:'completed',actual_application_date:'2026-12-20',
    production_unit_ids:['p'],product_name:'Prova',product_type:'treatment'}],{notebook_operation_records:[
      {id:'x',operation:'Raccolte',occurred_on:'2026-12-22',parcel_ids:['p'],operator_ids:[],equipment_ids:[],details:{},notes:''}
    ]},'g','2026-12-22')
  assert.match(warning.message,/22\/12\/2026/)
})

test('T12 e T15 · ZIP solo con orti autorizzati, identificativi e impronte verificati',async()=>{
  const {createHash}=await import('node:crypto')
  const {unzipSync,strFromU8}=await import('fflate')
  const {notebookBundle}=await import('../../services/notebookBundle')
  const input={ids:['a','b'],dataset:'phyto_register_eu' as const,from:'2025-12-01',to:'2026-01-31',includeVoided:true}
  function reader(mode:string):typeof fetch{
    return async url=>{
      const params=new URL(String(url),'https://local.test').searchParams
      const id=params.get('garden_id')
      assert.equal(params.get('includeVoided'),'true')
      if(mode==='denied'&&id==='b')return new Response(null,{status:403})
      const content=JSON.stringify({gardenId:mode==='other'?'c':id,schemaVersion:'ortomio-notebook-v2',
        dataset:input.dataset,period:{from:input.from,to:input.to},rows:id==='a'?[{registrationNumber:'012768'}]:[]})
      const hash=createHash('sha256').update(content).digest('hex')
      return new Response(content,{headers:{'X-Content-SHA256':mode==='corrupt'?'bad':hash}})
    }
  }
  const files=unzipSync(await notebookBundle(input,reader('valid')))
  const index=JSON.parse(strFromU8(files['indice.json']))
  assert.deepEqual(index.gardens.map((g:{rows:number})=>g.rows),[1,0])
  assert.equal(JSON.parse(strFromU8(files['orto-1.json'])).rows[0].registrationNumber,'012768')
  await assert.rejects(notebookBundle(input,reader('corrupt')),/export_mismatch/)
  await assert.rejects(notebookBundle(input,reader('other')),/export_mismatch/)
  await assert.rejects(notebookBundle(input,reader('denied')),/export_unavailable/)
  await assert.rejects(notebookBundle({...input,ids:['a','a']},reader('valid')),/invalid_selection/)
})

test('T09 · a cavallo di due campagne segnala insieme il vincolo e i dati mancanti',()=>{
  const rows=buildEntries({
    farm_parcels:[{id:'p',name:'Est',field_row_id:'f'}],
    treatment_register:[null,0,5,7].map((days,i)=>({id:String(i),treatment_date:'2026-12-30',
      parcel_id:'p',parcel_label:'Est',field_row_id:'f',pre_harvest_interval_days:days,voided_at:i===3?'2026-12-31':null})),
    harvest_logs:[{id:'h',field_row_id:'f',harvest_date:'2027-01-01'}],
  },true)
  const checks=harvestWarnings(rows,2027)
  assert.equal(checks.length,2)
  assert.deepEqual(new Set(checks.map(w=>w.interval)),new Set([null,5]))
})
