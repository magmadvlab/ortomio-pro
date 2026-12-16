import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEntries,harvestWarnings,type NotebookEntry,type NotebookRow} from '../../services/campaignNotebookService'
import {reviewTreatments} from '../../services/notebookReview'
import {technicalReview,type TechnicalFile} from '../../services/notebookTechnicalReview'
import {notebookNitrateControl} from '../../services/notebookNitrateControl'

const period={from:'2026-01-01',to:'2026-12-31'}
const rule={dal:period.from,al:period.to,fonte:'Test',numero:'17',avversita:'A',coltura:'B',
  unita:'kg' as const,minHa:0,maxHa:2,maxAnnoHa:4,passaggiAnno:2,giorni:7,rameGrammiPerUnita:250,
  ammesso:true,bio:false,etichetta:'1',sds:null}
const file:TechnicalFile={orto:'g',storicoDal:'2019-01-01',piani:[],concimi:[],fitosanitari:[rule,{...rule,numero:'18'}]}
function operation(id:string,detail:Record<string,string>,patch:NotebookRow={}):NotebookEntry{
  return buildEntries({treatment_register:[{id,product_name:'X',crop_name:'B',garden_id:'g',treatment_date:'2026-04-04',
    registration_number:'17',target_pest:'A',product_lot_code:id,phyto_job:id,pre_harvest_interval_days:7,
    parcel_id:'p',area_treated:5000,registered_parcel_sqm:10000,dosage:1,dosage_unit:'kg_per_ha',
    book_detail:detail as unknown as string,...patch}]},true)[0]
}
const notes=(rows:NotebookEntry[],parcel='')=>technicalReview(rows,file,period,parcel).at(-1)?.notes.join(' ')??''
test('R1 · il filtro conserva il dubbio sul campo mancante e rispetta orto e rettifica',()=>{
  const t=operation('t',{})
  const [h]=buildEntries({harvest_logs:[{id:'h',garden_id:'g',harvest_date:'2026-04-05'}]})
  assert.equal(harvestWarnings([t,h],2026,'p')[0].unlocated,true)
  assert.equal(harvestWarnings([t,h],2026,'q').length,0)
  assert.equal(harvestWarnings([{...t,parcelId:''},{...h,parcelId:'p'}],2026,'p')[0].unlocated,true)
  assert.equal(harvestWarnings([t,{...h,details:{garden_id:'other'}}],2026).length,0)
  assert.equal(harvestWarnings([t,{...h,parcelId:'p'}],2026)[0].unlocated,false)
  assert.equal(harvestWarnings([t,{...h,parcelId:'q'}],2026).length,0)
})
test('R2 · due lotti e due prodotti, annullamento parziale e codici indipendenti',()=>{
  const north=operation('l1',{workCode:'X',fraction:'Nord'})
  const south=operation('l2',{workCode:'X',fraction:'Sud'})
  const other=operation('l3',{workCode:'X'},{registration_number:'18'})
  assert.equal(reviewTreatments([north,south,other],[]).workCount,1)
  assert.match(notes([north,other,south]),/nell’anno 1.*Nessun precedente.*Dose annua non determinabile/)
  assert.equal(technicalReview([north,south,other],file,period).length,3)
  assert.match(notes([north,operation('l4',{workCode:'Y'})]),/nell’anno 2.*insufficiente/)
  assert.match(notes([north,operation('l4',{workCode:'X',fraction:'Nord'})]),/Conferma le porzioni/)
  south.details.voided_at=period.to
  assert.doesNotMatch(notes([north,south]),/Porzioni|insufficiente/)
})
test('R3 · quote storiche su due campi, filtro e storico del prossimo intervento',()=>{
  const both=operation('t',{sqm_p:'4000',sqm_q:'6000'},{area_treated:10000,production_unit_ids:['p','q'],
    production_unit_labels:['Est storico','Ovest storico']})
  const next=operation('t2',{},{treatment_date:'2026-04-05',parcel_id:'q',parcel_label:'Ovest nuovo'})
  assert.equal(technicalReview([both],file,period).length,1)
  assert.match(notes([both],'p'),/Est storico.*4000 m².*nell’anno 1/)
  assert.doesNotMatch(notes([both],'q'),/Est storico|4000 m²/)
  assert.match(notes([both,next],'q'),/nell’anno 2.*insufficiente.*Dose annua non determinabile/)
  assert.match(notes([operation('t',{sqm_p:'4000',sqm_q:'5999'},
    {area_treated:10000,production_unit_ids:['p','q']})]),/non ripartibile/)
  both.details.book_recheck=true
  assert.match(notes([both]),/non ripartibile/)
  assert.match(notes([both,next]),/storico incompleto/)
  both.details.voided_at=period.to
  assert.match(notes([both,next]),/nell’anno 1.*Nessun precedente/)
})
test('R4 · classificazione distinta per movimento e confronto sospeso in assenza del titolo',()=>{
  const entry:NotebookEntry={kind:'Concimazione',date:period.from,sourceTable:'fertilizer_application_logs',
    sourceId:'a',parcelId:'p',parcel:'Est',crop:'',warnings:[],title:'A e B',details:{area_applied:10000},
    fertilization:{productionUnits:[{id:'p',name:'Est'}],operators:[],equipment:[],waterVolume:null,totalWater:null,
      products:['a','b'].map(id=>({inventoryId:id,movementId:id,name:'Digestato '+id,quantity:100,unit:'kg'}))}}
  const logs=['a','b'].map(id=>({id,notebook_operation_id:'a',dosage:100,dosage_unit:'kg',nitrogen_n:2}))
  const run=()=>notebookNitrateControl([entry],'p',logs)[0]
  assert.equal(run().kgPerHa,null)
  const review=(id:string,status:string)=>({['nClass_'+id]:status,['nSource_'+id]:'Test',['nOrigin_'+id]:'Prova',['nDate_'+id]:period.to})
  const update=(status:string)=>{entry.details.book_detail={...review('a','Refluo'),...review('b',status)} as unknown as string}
  update('Da classificare')
  assert.equal(run().kg,2)
  assert.equal(run().kgPerHa,null)
  update('Escluso')
  assert.equal(run().kgPerHa,2)
  update('Refluo')
  assert.equal(run().kgPerHa,4)
  logs[1].notebook_operation_id='unrelated'
  assert.equal(run().kgPerHa,null)
})

function historicalPair(parcel:string,row:string,patch:NotebookRow={}){
  return buildEntries({
    harvest_logs:[{id:'h',garden_id:'g',harvest_date:'2026-04-04',field_row_id:'f',
      book_context:{origin:'recorded',parcel_id:'p'} as unknown as string}],
    treatment_register:[{id:'t',garden_id:'g',treatment_date:'2026-04-02',pre_harvest_interval_days:6,
      field_row_id:row,parcel_id:parcel,...patch}]
  },true)
}
test('R1 · stessa fila e campi discordanti, avviso incerto in entrambi i filtri',()=>{
  const pair=historicalPair('q','f')
  for(const field of ['','p','q']){
    const warnings=harvestWarnings(pair,2026,field)
    assert.equal(warnings.length,1)
    assert.equal(warnings[0].conflicting,true)
    assert.equal(warnings[0].unlocated,true)
    assert.equal(warnings[0].harvest.sourceId,'h')
    assert.equal(warnings[0].treatment.sourceId,'t')
  }
  assert.deepEqual(harvestWarnings(pair,2026,'r'),[])
})
test('R1 · stessa particella con file diverse, nessuna attribuzione certa',()=>{
  const [check]=harvestWarnings(historicalPair('p','other'),2026,'p')
  assert.equal(check.unlocated,true)
  assert.equal(check.conflicting,false)
  assert.deepEqual(harvestWarnings(historicalPair('q','other'),2026),[])
  assert.equal(harvestWarnings(historicalPair('p','f'),2026)[0].unlocated,false)
})
test('R1 · il filtro non crea conflitti multiparcella e rispetta rettifiche, orto e intervallo',()=>{
  const pair=historicalPair('q','f',{production_unit_ids:['p','q']})
  assert.equal(harvestWarnings(pair,2026,'p')[0].conflicting,false)
  assert.deepEqual(harvestWarnings(pair,2026,'q'),[])
  for(const patch of [{voided_at:period.to},{garden_id:'other'},{pre_harvest_interval_days:2},
    {treatment_date:'2026-04-05'},{use_type:'sementi'}]){
    assert.deepEqual(harvestWarnings(historicalPair('q','f',patch),2026),[])
  }
})
