import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {z} from 'zod'
import {unzipSync} from 'fflate'
import {notebookBundle} from '../../services/notebookBundle.server'
import {sha256Hex} from '../../services/regulatoryExportService.server'
import {previewImport,readCsv} from '../../services/notebookImport'
import {authorityDeadline,evidenceChecks,totalApplied} from '../../services/notebookChecks'
import {reviewDossier,isDocumentType} from '../../services/notebookDossier'
import {registrationReminders} from '../../services/registrationReminders'
import {notebookSchemaV2} from '../../services/notebookExport.server'
import {loadAuthorizedExportDataset,renderExportCsv,renderExportJson,renderExportPdf} from '../../services/regulatoryExportService.server'
import {shareCandidates} from '../../services/notebookShare.server'

test('A1 · raccolta nella stessa area prima del promemoria G7, senza falsi ritardi',()=>{
  const plan={id:'a',garden_id:'g',status:'completed',actual_application_date:'2027-06-02',field_row_id:'r',product_name:'Prova',product_type:'treatment'}
  const alerts=registrationReminders([plan],{garden_tasks:[{task_type:'Harvest',date:'2027-06-08',field_row_id:'r'}]},'g','2027-06-03')
  assert.match(alerts[0].message,/08\/06\/2027/)
  assert.equal(alerts[0].status,'pending')
  assert.equal(registrationReminders([plan],{},'g','2027-06-02',true).length,1)
  assert.equal(registrationReminders([plan],{garden_tasks:[{task_type:'Harvest',date:'2027-06-08',field_row_id:'other'}]},'g','2027-06-03').length,0)
})
test('A1 · CSV con colonne riordinate, separatori italiani, data inesistente e formula',()=>{
  const rows=readCsv('id;data;prodotto;coltura;dose;unita;area_m2\r\n1;02/06/2026;"Foo; Test";Mela;1,5;L/ha;200\r\n2;31/02/2026;Foo;Pera;1;g;20\n3;01/06/2026;=CMD();Mela;1;kg;20')
  const [a,b,c]=previewImport(rows,'2026-12-08')
  assert.equal(a.error,'');assert.equal(a.row.dose,1.5);assert.equal(a.row.product,'Foo; Test')
  assert.equal(a.row.date,'2026-06-02');assert.equal(a.row.unit,'l_per_ha')
  assert.ok(b.error);assert.ok(c.error)
  assert.throws(()=>readCsv('a;"foo'))
})
test('A2 e A3 · totali, miscele, dose su sementi, zero dichiarato e coordinate',()=>{
  assert.deepEqual(totalApplied({dosage:2,dosage_unit:'l_per_ha',area_treated:5000}),{value:1,unit:'L'})
  assert.equal(totalApplied({dosage:2,dosage_unit:'ml_per_liter'}),null)
  assert.equal(totalApplied({dosage:2,dosage_unit:'ml_per_liter',mixture_liters:500})?.value,1)
  assert.equal(totalApplied({dosage:2,dosage_unit:'l_per_ha',area_treated:5000,use_type:'sementi'}),null)
  assert.match(evidenceChecks({area_identification_method:'gps'},'Trattamento','2027-06-02').join(),/GPS/)
  const row=JSON.parse('{"book_detail":{"basis":"P2O5","phosphorus":"0"},"fertilizer_type":"organic","dosage":1,"dosage_unit":"kg"}')
  assert.deepEqual(evidenceChecks(row,'Concimazione','2027-06-02'),[])
  assert.match(evidenceChecks({},'Concimazione','2027-06-02').join(),/fosforo/)
})
test('A4 · selezione paginata di 101 interventi',async()=>{
  const values=Array.from({length:101},(_,i)=>({id:String(i)}))
  const query={select(){return this},eq(){return this},is(){return this},gte(){return this},lte(){return this},order(){return this},
    range(a:number,b:number){return {data:values.slice(a,b+1)}}}
  const out=await shareCandidates({from:()=>query},{gardenId:'g',userId:'u',from:'2026-01-01',to:'2026-12-31'})
  assert.deepEqual(out,values)
  assert.equal(isDocumentType(new TextEncoder().encode('<html>')),null)
  assert.equal(isDocumentType(new TextEncoder().encode('%PDF-1.7')),'application/pdf')
})
test('A5 · finestra di consegna anticipata, calendario e termine più vicino',()=>{
  assert.equal(authorityDeadline('2027-04-02','2027-04-30',null),null)
  assert.equal(authorityDeadline('2027-04-02','2027-04-30',['2027-04-05']),'2027-04-19')
  assert.equal(authorityDeadline('2027-04-02','2027-04-09',[]),'2027-04-09')
})
test('A5 · proiezione v2 usa una sola lettura e conserva CUAA, porzione, totale in tutti i formati',async()=>{
  const client={rpc:async()=>({data:{treatment_register:[{id:'a',treatment_date:'2027-01-01',product_name:'Test',area_treated:5000,
    dosage:2,dosage_unit:'l_per_ha',book_context:{origin:'recorded',cuaa:'STORICO'},book_detail:{fraction:'Nord',cropHa:'2'}}]}})}
  const out=await loadAuthorizedExportDataset(client as unknown as Parameters<typeof loadAuthorizedExportDataset>[0],{id:'g',user_id:'u'},'phyto_register_eu',{v2:true})
  const [row]=out.rows
  const bundle=notebookBundle({...out,dataset:'campaign_notebook'},{history:[],revisions:[],imports:[],cases:[],documents:[]})
  const files=unzipSync(bundle)
  const index=JSON.parse(new TextDecoder().decode(files['indice.json']))
  assert.equal(index.files.length,8)
  for(const item of index.files)assert.equal(sha256Hex(files[item.name]),item.sha256)
  assert.throws(()=>notebookBundle(out,{}))
  assert.deepEqual([row.cuaa,row.cropHa,row.totalProduct,row.totalProductUnit],['STORICO',2,1,'L'])
  for(const render of [renderExportJson,renderExportCsv,renderExportPdf])assert.match(new TextDecoder().decode(render(out)),/Nord/)
  assert.deepEqual(JSON.parse(readFileSync('public/schemas/ortomio-notebook-v2.json','utf8')),z.toJSONSchema(notebookSchemaV2))
})
test('A6 e A7 · prove AMS per campagna e organismo, senza riutilizzare il 2026',()=>{
  const d={agency:'AGEA',profile:'PAC',region:'Basilicata',marker:'prato',intervention:'test',notice:'',deadline:'',parcel:'',declaredParcel:'',outcome:'',notes:''}
  assert.match(reviewDossier(2026,d).checks.join(),/Occorrono le foto/)
  assert.match(reviewDossier(2026,{...d,marker:'BCAA6'}).checks.join(),/raccomandata/)
  assert.doesNotMatch(reviewDossier(2027,d).checks.join(),/Occorrono/)
  assert.doesNotMatch(reviewDossier(2026,{...d,agency:'Altro'}).checks.join(),/Occorrono/)
})
