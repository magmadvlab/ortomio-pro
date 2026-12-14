import test from 'node:test'
import assert from 'node:assert/strict'
import {parseTechnicalFile,technicalReview,type TechnicalFile} from '../../services/notebookTechnicalReview'
import type {NotebookEntry} from '../../services/campaignNotebookService'
import {rainWindow} from '../../services/notebookRain'
import {ledgerCsv,materialLedger} from '../../services/notebookLedger'
import {buildPersistedForecastSnapshots} from '../../services/environmentalMonitoringService'

const period={from:'2026-01-01',to:'2026-12-31'}
const rules:TechnicalFile={orto:'g',storicoDal:'2019-01-01',piani:[],concimi:[],fitosanitari:[{
  fonte:'Prova sintetica',numero:'17',dal:'2019-01-01',al:'2026-12-31',avversita:'A',coltura:'B',
  unita:'kg',minHa:1,maxHa:2,maxAnnoHa:3,passaggiAnno:2,giorni:7,rameGrammiPerUnita:250,
  ammesso:true,bio:false,etichetta:'V1',sds:null}]}
const event=(date:string,dosage=1):NotebookEntry=>({sourceTable:'treatment_register',sourceId:date,title:'X',kind:'Trattamento',
  parcelId:'p',parcel:'Nord',crop:'B',warnings:[],date,details:{registration_number:'000017',dosage,dosage_unit:'kg_per_ha',
    area_treated:2000,registered_parcel_sqm:2000,target_pest:'A'}})
const notes=(rows:NotebookEntry[],file=rules)=>technicalReview(rows,file,period).at(-1)?.notes.join(' ')??''
test('Fonti datate per orto, coltura, avversità e versione, nessun parere per dati ambigui',()=>{
  assert.throws(()=>parseTechnicalFile(rules,'altro'))
  assert.throws(()=>parseTechnicalFile({...rules,fitosanitari:[{...rules.fitosanitari[0],maxHa:0.1}]},'g'))
  const e=event('2026-04-04')
  assert.match(notes([e],parseTechnicalFile(rules,'g')),/BIO non ammesso/)
  assert.match(notes([e],{...rules,fitosanitari:[...rules.fitosanitari,...rules.fitosanitari]}),/non verificabile/)
  assert.match(notes([{...e,crop:'X'}]),/non verificabile/)
  assert.match(notes([e],{...rules,fitosanitari:[{...rules.fitosanitari[0],al:'2026-04-03'}]}),/non verificabile/)
})
test('Dose, passaggi annui, intervallo al limite, anno precedente, annullamenti e doppioni',()=>{
  const first=event('2026-01-02'),second=event('2026-01-09',2)
  const rows=[event('2025-12-31'),first,first,second]
  assert.match(notes(rows),/Intervallo · 7 giorni/)
  assert.match(notes(rows),/Dose annua 3 kg/)
  assert.doesNotMatch(notes(rows),/limite superato|fuori intervallo/)
  const third=event('2026-01-10',2.1)
  assert.match(notes([...rows,third]),/fuori intervallo.*3 · limite superato.*insufficiente.*5,1 kg\/ha · limite superato/)
  third.details.voided_at='2026-02-01'
  assert.equal(notes([...rows,third]),notes(rows))
})
test('Rame su sette anni solari, altra particella, incompletezza e unità non convertibili',()=>{
  const e=event('2026-09-10')
  const rows=[event('2019-12-31'),event('2020-01-01'),{...event('2021-01-01'),parcelId:'q'},e]
  assert.match(notes(rows),/Rame dal 2020-01-01 · 0,5 kg\/ha/)
  assert.match(notes(rows,{...rules,storicoDal:null}),/Rame non determinabile/)
  e.details.registered_parcel_sqm=3000
  assert.match(notes(rows),/Dose annua non determinabile.*Rame non determinabile/)
  e.details.dosage_unit='L/ha'
  assert.match(notes(rows),/Dose non verificabile/)
})
test('Piogge senza stime sintetiche, dati estranei, doppioni o falsi zeri',()=>{
  const today='2026-03-01'
  const log={garden_id:'g',log_date:'2026-02-28',precipitation_mm:0,data_source:'sensor'}
  const snapshots=buildPersistedForecastSnapshots({dates:[today,'2026-03-02'],tempMax:[10,11],tempMin:[2,3],precipitationMm:[0,null]},
    {generatedFromDate:today,generatedAt:today+'T10:00:00Z',source:'open_meteo_forecast'})
  assert.equal(snapshots.length,1)
  const rows=rainWindow([log,{...log,garden_id:'other',precipitation_mm:19},{...log,log_date:today,raw_data:{forecastSnapshots:snapshots}}],'g',today)
  assert.equal(rows.length,37)
  assert.deepEqual(rows.slice(28,32).map(r=>r.mm),[null,0,0,null])
  assert.equal(rainWindow([log,log],'g',today)[29].mm,null)
  assert.equal(rainWindow([{...log,weather_conditions:'fallback_synthetic'}],'g',today)[29].mm,null)
})
test('Registro delle trappole, saldo reale e celle CSV non eseguibili',()=>{
  const data=materialLedger([{id:'l',product:'=test',unit:'pz',code:'01',date:'2026-03-01',category:'trappole',amount:3000,
    expiry:'',supplier:'',sector:'',document:'',exits:[{id:'m',amount:1000,reason:'Impiego',notes:'',date:'2026-03-02'}]}])
  assert.deepEqual(data[2].slice(-4),[0,1,2,'pz'])
  assert.match(ledgerCsv(data),/"'=test"/)
})

import {costGroups,recordedTotal,weightedStock,priceHeader} from '../../services/notebookCosts'
import {lotPath,lotTarget} from '../../services/notebookOrigin'
import {buildEntries} from '../../services/campaignNotebookService'
import QRCode from 'qrcode'
test('Consuntivi, terzisti e superficie unica anche con un doppione o un importo mancante',()=>{
  const cost=recordedTotal({crop:'Vite',operator:'A',machine:'B',hours:2,rate:15,machineHours:1.5,machineRate:20,
    external:25,supplies:10,other:5,reference:'Test'})
  assert.equal(cost,100)
  const a={entry:event('2026-03-01'),amount:cost},b={entry:event('2026-03-02'),amount:cost}
  assert.equal(costGroups([a,b,a])[0].perHa,1000)
  assert.equal(costGroups([a,{entry:b.entry}])[0].perHa,null)
  a.entry.details.area_treated=1000
  b.entry.details.area_treated=1500
  assert.equal(costGroups([a,b])[0].perHa,null)
  assert.equal(costGroups([a,{entry:{...b.entry,parcelId:'q'},amount:100}]).length,2)
})
test('Media ponderata con acquisti, reso, consumo e rettifiche, unità separate',()=>{
  const csv=[priceHeader,'1;A;kg;carico;10;3','2;A;kg;carico;30;5','3;A;kg;reso;5;','4;A;kg;scarico;10;',
    '5;A;kg;rettifica-;5;','6;A;kg;rettifica+;10;6','7;A;L;carico;2;8'].join('\n')
  const balances=weightedStock(csv)
  assert.deepEqual(balances.map(b=>[b.quantity,b.average,b.value]),[[30,5,150],[2,8,16]])
  assert.throws(()=>weightedStock(csv+'\n8;A;kg;scarico;31;'))
  assert.throws(()=>weightedStock(csv+'\n7;A;kg;carico;3;5'))
})
test('Il QR contiene solo la pagina privata con ID di uscita e fonte, anche da operazione',async()=>{
  const id='00000000-0000-4000-8000-000000000001',key='op:00000000-0000-4000-8000-000000000002'
  const url=new URL(lotPath(id,2026,id,key),'http://127.0.0.1')
  assert.deepEqual(lotTarget(url.hash),{dispatch:id,key})
  assert.equal(url.searchParams.get('detail'),'partite')
  assert.equal(lotTarget(url.hash+'?extra=1'),null)
  assert.match(await QRCode.toDataURL(url.href),/^data:image\/png;base64,/)
})
test('Prima della coltura il lavoro resta unico e riconoscibile anche dopo associazione del filare',()=>{
  const watering_logs=[{id:'acqua',date:'2026-03-01',completed:true,liters_applied:12,field_row_id:'f'}]
  const before=buildEntries({watering_logs})
  const after=buildEntries({watering_logs,farm_parcels:[{id:'p',name:'Nord',field_row_id:'f'}]})
  assert.equal(before[0].crop,'')
  assert.equal(after.length,1)
  assert.equal(after[0].sourceId,before[0].sourceId)
  assert.equal(after[0].parcelId,'p')
  assert.equal(after[0].details.liters_applied,12)
})

import {profiles,reviewDossier} from '../../services/notebookDossierReview'
test('Fascicoli separati per profilo, territorio, data e particella',()=>{
 const plot='00000000-0000-4000-8000-000000000001'
 const row={id:'a',category:'Documento',title:'Prova',reference:'ABC',targets:['farm_parcels/'+plot],links:1,from:'2026-03-01',until:'2026-04-30'}
 for(const profilo of profiles){
   const raw=JSON.stringify({profilo,fonte:'Test',versione:'v1',regione:'Lazio',coltura:'Vite',campagna:2026,dal:'2026-01-01',al:'2026-12-31',requisiti:[{voce:'A',categoria:row.category,riferimento:row.reference}]})
   const check=(rows:typeof row[],at='2026-04-30',region='Lazio')=>reviewDossier(raw,rows,2026,at,region,'Vite',plot).checks[0].esito
   assert.equal(check([row]),'Documento presente')
   assert.equal(check([{...row,targets:[]}]),'Prova mancante')
   assert.equal(check([row,row]),'Più prove da verificare')
   assert.equal(check([row],'2026-05-01'),'Periodo non verificato')
   assert.throws(()=>check([row],'2026-05-01','Toscana'))
   assert.throws(()=>check([row],'2027-01-01'))
 }
})
test('Piano datato e azoto sullo stesso appezzamento senza duplicazione',()=>{
 const entry:NotebookEntry={kind:'Concimazione',date:'2026-03-01',sourceTable:'fertilizer_application_logs',sourceId:'one',parcelId:'A',parcel:'Campo',crop:'',warnings:[],title:'Concimazione',details:{fertilizer_type:'manure',dosage:100,dosage_unit:'kg',nitrogen_n:5,area_applied:1000}}
 const plan={appezzamento:'A',zona:'Zona test',fonte:'Test',dal:period.from,al:period.to,pianoNRefluiHa:60,limiteNRefluiHa:40}
 const result=notes([entry,entry],{...rules,piani:[plan]})
 assert.match(result,/Residuo piano 10 kg/)
 assert.match(result,/Limite della fonte superato/)
 assert.match(notes([entry],{...rules,piani:[{...plan,al:'2026-11-30'}]}),/non verificabili/)
})


import {collectRain,plotWindow} from '../../services/notebookRain'
import {reconcileStock} from '../../services/notebookLedger'
import {materialCategories,materialUnits,type MaterialLot} from '../../services/notebookMaterials'
import {guide,suggestedProofs,ecoScreen,registerFields} from '../../services/notebookProfileChecks'
test('Confronto NPK con più apporti su un unico ettaro e analisi mancante',()=>{
 const base:NotebookEntry={kind:'Concimazione',date:'2026-03-01',sourceTable:'fertilizer_application_logs',sourceId:'one',parcelId:'A',parcel:'Campo',crop:'',warnings:[],title:'Concimazione',details:{fertilizer_type:'manure',dosage:100,dosage_unit:'kg',nitrogen_n:5,phosphorus_p:2,potassium_k:4,area_applied:10000,wholeParcel:true}}
 const file={...rules,piani:[{appezzamento:'A',zona:'Zona',fonte:'Test',dal:period.from,al:period.to,pianoNRefluiHa:null,limiteNRefluiHa:null,npk:{N:15,P:4,K:6}}]}
 const run=(e:NotebookEntry)=>technicalReview([base,base,e],file,period,'A',[],false).at(-1)?.notes.join(' ')
 const second={...base,sourceId:'two'}
 assert.match(run(second)!,/residuo 5 kg.*residuo 0 kg.*residuo -2 kg/)
 assert.match(run({...second,details:{...second.details,potassium_k:null}})!,/K non determinabile/)
})
test('Finestre meteo per terreno, zeri, giorni assenti e previsione obsoleta',async()=>{
 const today='2026-12-14'
 const data=await collectRain(today,40,16,async url=>{
   const archive=String(url).includes('archive-api')
   return Response.json({daily_units:{precipitation_sum:'mm'},daily:{time:archive?['2026-12-12','2026-12-13']:[today],precipitation_sum:archive?[0,null]:[5]}})
 })
 assert.equal(data.length,2)
 const days=plotWindow(data.map(d=>({...d,issued:today,latitude:40,longitude:16})),today)
 assert.equal(days.length,37)
 assert.deepEqual(days.slice(28,31).map(d=>d.mm),[0,null,5])
 assert.equal(plotWindow([{day:today,issued:'2026-12-13',kind:'forecast',mm:2,latitude:40,longitude:16}],today)[30].mm,null)
 assert.deepEqual(await collectRain(today,40,16,async()=>Response.error()),[])
})
test('Quadratura per lotto inclusi scarichi automatici, unità e duplicati',()=>{
 const lot={id:'a',product_name:'X',unit:'kg',balance:7,history_complete:true,lot_code:'1'}
 const input={lot:'a',day:'2026-03-02',origin:'manual',event:'x',reason:'carico',unit:'kg',delta:12}
 const exit={...input,origin:'treatment',delta:-5}
 assert.equal(reconcileStock([lot],[input,exit]).at(-1)?.at(-1),'Quadrato')
 for(const events of [[input],[input,exit,exit],[input,{...exit,unit:'L'}]])
  assert.equal(reconcileStock([lot],events).at(-1)?.at(-1),'Da verificare')
})
for(const category of Object.keys(materialCategories) as MaterialLot['category'][])test('Carico, impiego, reso e smaltimento · '+category,()=>{
 for(const unit of materialUnits(category)){
  const lot:MaterialLot={category,unit,id:'1',date:'2026-02-01',product:'A',code:'01',amount:9000,sector:'',supplier:'',document:'',expiry:'',
    exits:(['Impiego','Reso','Smaltimento'] as const).map((reason,i)=>({reason,id:String(i),date:'2026-02-02',notes:'',amount:1000*(i+1)}))}
  const result=materialLedger([lot])
  assert.deepEqual(result.slice(1).map(row=>row[8]),[9,8,6,3])
  assert.equal(ledgerCsv(result).split('\r\n').length,5)
  assert.throws(()=>materialLedger([lot,lot]))
  assert.throws(()=>materialLedger([{...lot,exits:[lot.exits[0],lot.exits[0]]}]))
 }
})
test('Profili con fonti, soglie ECO 2026 e campi del registro',()=>{
 for(const p of profiles)assert.ok(suggestedProofs(p).length>=3)
 for(const p of profiles)assert.match(guide(p).url,/^https:/)
 for(const [p,key,limit] of [['ECO 2','inerbimento',70],['ECO 3','potaturaBiennale',100],['ECO 4','anniRotazione',2],['ECO 5','riposoAziendale',4]] as const){
  assert.match(ecoScreen(p,2026,{livello:1,[key]:limit-1})[0],/sotto soglia|inferiore/)
  assert.match(ecoScreen(p,2026,{livello:1,[key]:limit})[0],/raggiunta|almeno/)
  assert.match(ecoScreen(p,2027,{livello:1,[key]:limit})[0],/solo/)
 }
 const e=event('2026-03-01')
 const rows=registerFields([e,e,{...e,sourceId:'two',details:{voided_at:'oggi'}}],'GLOBALG.A.P.')
 assert.equal(rows.length,1)
 assert.equal(rows[0].fields.doseHa,1)
 assert.ok(rows[0].missing.includes('operatore'))
})


import {applicationDocs} from '../../services/notebookTechnicalReview'
test('Documenti datati dell’intervento, revisione ambigua e altra operazione',()=>{
 const e=event('2026-03-01')
 const label={id:'1',category:'Etichetta',valid_from:e.date,valid_until:e.date,reference:'R1',notebook_document_links:[{target_table:e.sourceTable,target_id:e.sourceId}]}
 const sds={...label,id:'2',category:'Scheda di sicurezza (SDS)',reference:'S1'}
 assert.deepEqual(applicationDocs([label,sds],e,'R1','S1').map(r=>r.id),['1','2'])
 for(const docs of [[label,label],[{...label,valid_until:'2026-02-28'}],[{...label,notebook_document_links:[]}],[{...label,reference:'R2'}]])
  assert.equal(applicationDocs(docs,e,'R1','S1')[0].id,null)
})


import regions from '../../data/notebookRegions.json'
import {reusableTemplate} from '../../services/notebookDossierReview'
test('Modelli territoriali senza misure o prove della singola particella',()=>{
 assert.equal(Object.keys(regions).length,21)
 for(const [region,url] of Object.entries(regions)){
  assert.equal(new URL(url).protocol,'https:')
  const raw=JSON.stringify({profilo:'Produzione integrata',regione:region,fonte:url,versione:'1',campagna:2026,coltura:'Vite',dal:'2026-01-01',al:'2026-12-31',misure:{copertura:75},requisiti:[{voce:'A',categoria:'Mappa',riferimento:'Documento riservato'}]})
  const m=reusableTemplate(raw,region,'Vite',2026,'Produzione integrata')
  assert.equal(m.misure,undefined)
  assert.equal(m.requisiti[0].riferimento,'')
  assert.throws(()=>reusableTemplate(raw,'territorio errato','Vite',2026,'Produzione integrata'))
  assert.throws(()=>reusableTemplate(raw,region,'Olivo',2026,'Produzione integrata'))
  assert.throws(()=>reusableTemplate(raw,region,'Vite',2027,'Produzione integrata'))
 }
})


import {identifyZone} from '../../services/notebookVulnerableZones'
test('ZVN · intersezione reale, confini, fori, annata e bilancio prudente',()=>{
 const box=(a:number,b:number)=>[[a,a],[b,a],[b,b],[a,b],[a,a]]
 const row={parcel:'A',start:period.from,end:period.to,geometry:{type:'Polygon',coordinates:[box(2,4)]}}
 const feature={type:'Feature',properties:{zona:'ZVN'},geometry:{type:'Polygon',coordinates:[box(1,6)]}}
 const map={type:'FeatureCollection',regione:'Veneto',versione:'test',fonte:'https://example.invalid/test',dal:period.from,al:period.to,features:[feature]}
 const read=(raw:unknown)=>identifyZone(raw,[[row,row]],'A',period)
 assert.equal(read(map).zone,'ZVN')
 assert.equal(read({...map,features:[{...feature,properties:{zona:'NON_ZVN'},geometry:{type:'MultiPolygon',coordinates:[[box(1,6)]]}}]}).zone,'NON_ZVN')
 for(const coordinates of [[box(5,7)],[box(3,5)],[box(4,6)],[box(1,6),box(1.5,5)],[box(1,6),box(2.2,3)]]){
   assert.equal(read({...map,features:[{...feature,geometry:{type:'Polygon',coordinates}}]}).zone,undefined)
 }
 assert.equal(read({...map,al:'2026-03-01'}).zone,undefined)
 assert.equal(read({...map,features:[feature,feature]}).zone,undefined)
 assert.equal(identifyZone(map,[[row]],'B',period).zone,undefined)
 assert.throws(()=>read({...map,crs:'EPSG:3857'}))
 const entry:NotebookEntry={kind:'Concimazione',date:'2026-03-01',sourceTable:'fertilizer_application_logs',sourceId:'one',parcelId:'A',parcel:'Campo',crop:'',warnings:[],title:'Concimazione',details:{fertilizer_type:'manure',dosage:100,dosage_unit:'kg',nitrogen_n:5,area_applied:1000}}
 const review=(regione:string)=>technicalReview([entry],{...rules,piani:[{regione,appezzamento:'A',zona:'ZVN',fonte:'test',dal:period.from,al:period.to,pianoNRefluiHa:60,limiteNRefluiHa:55}]},period,'A',[],true,[],read(map)).at(-1)?.notes.join(' ')??''
 assert.match(review('Veneto'),/Residuo piano 10/)
 assert.match(review('Puglia'),/confronto sospeso/)
 assert.doesNotMatch(review('Puglia'),/Entro il limite/)
})


import piedmont from './fixtures/zvn-piemonte.json'
test('Piemonte · fascia fluviale ufficiale, confronto indipendente con GEOS su tre particelle',()=>{
 const zones=piedmont.plots.map(geometry=>identifyZone(piedmont.layer,[[{geometry,start:period.from,end:period.to,parcel:'A'}]],'A',period))
 assert.equal(zones[0].zone,'ZVN')
 assert.match(zones[1].note,/contatto/)
 assert.match(zones[2].note,/Copertura assente/)
 const entry:NotebookEntry={kind:'Concimazione',date:'2026-03-01',sourceTable:'fertilizer_application_logs',sourceId:'one',parcelId:'A',parcel:'Campo',crop:'',warnings:[],title:'Concimazione',details:{fertilizer_type:'manure',dosage:100,dosage_unit:'kg',nitrogen_n:5,area_applied:1000}}
 const plan={appezzamento:'A',regione:'Piemonte',zona:'ZVN',fonte:'Limite sintetico',dal:period.from,al:period.to,pianoNRefluiHa:60,limiteNRefluiHa:45}
 const check=(nitrogen_n:number|null,index=0)=>technicalReview([{...entry,details:{...entry.details,nitrogen_n}}],{...rules,piani:[plan]},period,'A',[],true,[],zones[index]).at(-1)?.notes.join(' ')??''
 assert.match(check(5),/50 kg N\/ha.*Limite della fonte superato/)
 assert.match(check(null),/Azoto non determinabile/)
 assert.doesNotMatch(check(null),/superato|Entro il limite/)
 assert.match(check(5,1),/confronto sospeso/)
})

import {certificationReview,edition,certificationPdf,certificationProofs} from '../../services/notebookCertificationReview'
for(const profile of ['SQNPI','GLOBALG.A.P.'] as const){
 test(profile+' · edizione, allegati, rettifiche, particella, righe e PDF',async()=>{
   const plot='11111111-1111-4111-8111-111111111111'
   const template={...edition(profile,'Umbria',2026),profilo:profile,regione:'Umbria',campagna:2026,coltura:'B',
     dal:period.from,al:period.to,requisiti:certificationProofs(profile,'Umbria',2026).slice(0,2)}
   const {sections,proofs,...input}=template
   assert.ok(proofs?.length)
   input.requisiti[0].riferimento='r'
   const t={...event('2026-03-01'),parcelId:plot}
   const updated={...t,details:{...t.details,revision_no:2,product_name:'NomeNuovo',pre_harvest_interval_days:0}}
   const water={...t,sourceId:'acqua',kind:'Irrigazione' as const,crop:'',details:{liters_applied:18}}
   const check=(patch:object={})=>certificationReview(JSON.stringify({...input,...patch}),
     [{id:'doc',category:'Altra prova',title:'a',from:period.from,until:period.to,links:1,reference:'r',targets:['farm_parcels/'+plot]}],
     2026,'2026-12-14','Umbria','B',plot,[updated,t,water,water,{...t,sourceId:'no',details:{voided_at:'x'}},
      {...t,sourceId:'altro',parcelId:'q'},{...t,sourceId:'domani',date:'2026-12-15'},
      {...t,kind:'Concimazione',details:{fertilizer_name:'ConcimeA'}},{...t,kind:'Trapianto',title:'TrapiantoA'}],profile)
   assert.throws(()=>check({versione:'altra'}))
   assert.throws(()=>check({fonte:'altra'}))
   assert.equal(edition(profile,'Umbria',2027),undefined)
   if(profile==='SQNPI')assert.equal(edition(profile,'Lazio',2026),undefined)
   const result=check()
   assert.deepEqual(result.documents.slice(0,3).map(d=>d.esito),['Documento presente','Prova mancante','Voce omessa'])
   assert.deepEqual(result.records.map(r=>r.section),[sections![0],sections![2],sections![1],sections![3]??'Contesto'])
   assert.deepEqual(result.absent,[sections![2]])
   assert.equal(result.excluded,1)
   if(profile==='GLOBALG.A.P.'){
     for(const key of ['data','coltura','unità','prodotto','sostanza','carenzaGiorni','quantità','doseHa','unita','attrezzatura','avversita','operatore'])
       assert.ok(Object.hasOwn(result.records[0].fields,key),key)
     assert.match(result.records[0].notes.join(' '),/fine intervento.*autorizzazione tecnica.*32\.02\.02/)
   }
   assert.equal(result.records[0].fields.quantità,0.2)
   assert.equal(result.records[0].fields.carenzaGiorni,0)
   assert.equal(result.records[1].fields.acqua,18)
   const pdf=Buffer.from((await certificationPdf(result,'g')).output('arraybuffer')).toString('latin1')
   for(const label of [profile,'NomeNuovo','ConcimeA','TrapiantoA','Voce omessa',...sections!])assert.ok(pdf.includes(label),label)
   assert.equal(pdf.match(/acqua = 18/g)?.length,1)
   assert.ok(!pdf.includes('domani'))
 })
}

import {regionalEditions,regionalScreen} from '../../services/notebookRegionalEditions'
test('DPI · melo, piano da 121 kg/ha, edizione e deroga',()=>{
 for(const r of regionalEditions){
   const m={...r,profilo:'Produzione integrata' as const,requisiti:[{voce:'Piano',categoria:'Altra prova',riferimento:'P'}],
     misure:{inProduzione:1,deroga:0,resaTHa:32,azotoPianoKgHa:121}}
   const result=regionalScreen(m,r.dal).join(' ')
   assert.match(result,r.regione==='Piemonte'?/75 kg.*oltre standard/:/80 kg.*incremento da giustificare/)
   assert.match(regionalScreen({...m,misure:{...m.misure,deroga:1}},r.al).join(' '),/non dimostrata/)
   for(const patch of [{coltura:'Vite'},{regione:'Lazio'},{campagna:2027},{fonte:'x'},{versione:'y'},{dal:'2026-01-01'}])
     assert.throws(()=>regionalScreen({...m,...patch},r.dal))
   assert.throws(()=>regionalScreen(m,'2026-01-01'))
   assert.throws(()=>regionalScreen(m,'2027-01-01'))
   const saved=reusableTemplate(JSON.stringify({profilo:m.profilo,regione:r.regione,versione:r.versione,campagna:2026,dal:r.dal,al:r.al,
     fonte:r.fonte,coltura:r.coltura,misure:m.misure,requisiti:m.requisiti}),r.regione,r.coltura,2026,m.profilo)
   assert.equal(saved.misure,undefined)
   assert.equal(saved.requisiti[0].riferimento,'')
 }
})

import {ecoReview,ecoMeasures,ecoEdition} from '../../services/notebookEcoReview'
test('ECO 2–5 · collegamenti per voce, data del testo, soglie ed eccezioni separate',()=>{
 const plot='11111111-1111-4111-8111-111111111111'
 for(const p of ['ECO 2','ECO 3','ECO 4','ECO 5'] as const){
   const key=Object.keys(ecoMeasures(p)!)[0]
   const m={profilo:p,campagna:2026,regione:'Lazio',coltura:'X',dal:'2026-06-30',al:period.to,fonte:guide(p).url,versione:ecoEdition,
     misure:{livello:1,deroga:1,quotaAmmissibile:4},requisiti:[{voce:key,categoria:'Altra prova',riferimento:'P'},{voce:'deroga',categoria:'Altra prova',riferimento:''}]}
   const dossier=reviewDossier(JSON.stringify(m),[{id:'doc',category:'Altra prova',title:'a',from:period.from,until:period.to,links:1,reference:'P',targets:['farm_parcels/'+plot]}],2026,m.dal,m.regione,'X',plot,true)
   const lines=ecoReview(dossier,m.dal).join(' ')
   assert.match(lines,new RegExp('Prova '+key+' · Documento presente'))
   assert.match(lines,/Prova deroga · Prova mancante/)
   assert.match(lines,/voce omessa/)
   assert.match(ecoReview(dossier,'2026-06-29')[0],/fuori edizione/)
   dossier.m.versione='non verificata'
   assert.match(ecoReview(dossier,m.dal)[0],/fuori edizione/)
 }
 assert.match(ecoScreen('ECO 2',2026,{senzaLavorazioni:0}).join(' '),/criticità dichiarata.*ancora da completare/)
 assert.match(ecoScreen('ECO 3',2026,{pianteHa:301}).join(' '),/atto territoriale/)
 assert.match(ecoScreen('ECO 4',2026,{casoAutomatico:1,zootecniaOConservativa:1}).join(' '),/pluriennali.*esenzione/)
 assert.match(ecoScreen('ECO 5',2026,{livello:2,arboree:1,ettariContigui:0.25,larghezzaM:19,coperturaApistica:70}).join(' '),/raggiunta.*sotto soglia.*raggiunta/)
 assert.match(ecoScreen('ECO 5',2026,{livello:2,arboree:0,fasciaNecessaria:1,fasciaM:6}).join(' '),/massimo 5 m/)
})

import {ageaModel,conditionalityReport,conditionalityPdf} from '../../services/notebookConditionality'
test('AGEA 78/2026 · 20 codici, due superfici, soglie, allegati e PDF',async()=>{
 const plot='11111111-1111-4111-8111-111111111111'
 const at='2026-09-10'
 const raw=JSON.stringify({...ageaModel,regione:'Lazio',coltura:'Melo',campagna:2026,profilo:'Condizionalità',
   requisiti:[{...ageaModel.requisiti[0],riferimento:'P'}]})
 const result=reviewDossier(raw,[{title:'a',category:'Altra prova',id:'valid',reference:'P',targets:['farm_parcels/'+plot],links:1,
   from:period.from,until:period.to}],2026,at,'Lazio','Melo',plot,true)
 const report=()=>conditionalityReport(result,at)
 assert.equal(report().length,24)
 assert.equal(report()[0][3],'Documento presente')
 assert.equal(report()[1][3],'Voce omessa')
 assert.match(report()[0][2],/Superfici/)
 for(const [a,b,count] of [[10,30,20],[11,30,1],[11,31,0],[31,11,0]]){
   result.m.misure={ammissibileHa:a,agricolaHa:b}
   assert.equal(report().filter(r=>r[2].includes('esenzione')).length,count)
 }
 const pdf=Buffer.from((await conditionalityPdf(result,at,'g',plot)).output('arraybuffer')).toString('latin1')
 for(const code of ['CGO 11','BCAA 9','Domanda geospaziale','Documento presente','Voce omessa'])assert.ok(pdf.includes(code),code)
 assert.throws(()=>conditionalityReport(result,'2026-08-30'))
 result.m.versione='2027'
 assert.throws(report)
})

import {registerEdition,compareRegisters,blankSheets} from '../../services/notebookRegisterComparison'
for(const [profile,year] of [['Misura 214',2021],['Misura 10',2022],['BIO',2026]] as const){
 test(profile+' · confronto campi del registro e fonte pertinente',()=>{
   const region='Emilia-Romagna'
   const plot='11111111-1111-4111-8111-111111111111'
   const spec=registerEdition(profile,region,year)!
   const {sections,proof,...template}=spec
   const raw=JSON.stringify({...template,profilo:profile,regione:region,coltura:'B',campagna:year,
     requisiti:[{voce:proof,categoria:'Altra prova',riferimento:'P'}]})
   const result=reviewDossier(raw,[{title:'a',category:'Altra prova',id:'valid',reference:'P',targets:['farm_parcels/'+plot],links:1,
     from:spec.dal,until:spec.al}],year,spec.al,region,'B',plot)
   const date=year+'-03-01'
   const e={...event(date),parcelId:plot}
   const sheets=blankSheets(spec)
   const name=profile==='BIO'?'Colturale':'Trattamenti'
   sheets[name][0]={...sheets[name][0],data:date,quantità:'0.3',unità:'kg'}
   const run=()=>compareRegisters(result,JSON.stringify(sheets),[e,e,{...e,sourceId:'altro',parcelId:'q'}],'g',plot,spec.al)
   const rows=run()
   assert.ok(rows.some(r=>r.includes('Valore o unità diversi')&&r.includes('0.2')))
   assert.equal(rows.filter(r=>r.includes('Trattamento')).length,1)
   const ambiguous=compareRegisters(result,JSON.stringify(sheets),[e,{...e,sourceId:'secondo'}],'g',plot,spec.al)
   assert.ok(ambiguous.some(r=>r.includes('Operazioni o unità multiple, verificare ripartizione')))
   assert.ok(!ambiguous.some(r=>r.includes('Valore coincidente')))
   result.checks[0].coverage!.from=year+'-04-01'
   assert.throws(run)
   assert.ok(compareRegisters(result,'{}',[e],'g',plot,spec.al).some(r=>r.includes('Operazioni fuori copertura: 1')))
   result.checks[0].coverage!.from=spec.dal
   const csv=ledgerCsv(rows)
   for(const s of Object.keys(sections))assert.ok(csv.includes(s),s)
   if(profile==='BIO'){
     for(const field of ['quantitàBio','quantitàConvenzionale','partitaIvaOCF','documentoFiscale','quantitàVenduta','produzioneQ','are'])assert.ok(csv.includes(field))
     assert.ok(!rows.some(r=>r.includes('Vendite')&&r.includes('Trattamento')))
   }else assert.equal(registerEdition(profile,'Lazio',year),undefined)
   assert.equal(registerEdition(profile,region,year+1),undefined)
   sheets[name].push(sheets[name][0])
   assert.throws(run)
   sheets[name].pop()
   sheets[name][0].data='2010-01-01'
   assert.throws(run)
   sheets[name][0].data=date
   result.checks[0].esito='Periodo non verificato'
   assert.throws(run)
 })
}

import {organicFertilizer,organicTreatment} from '../../services/notebookOrganicReview'
test('BIO · identità, stato italiano, etichetta e limiti degli allegati UE',()=>{
 const e=event('2026-12-14')
 Object.assign(e.details,{registration_number:'13',product_name:'THIOPRON',active_ingredient:'SULPHUR (ZOLFO)'})
 const rule={...rules.fitosanitari[0],numero:'13',bio:true}
 const file={...rules,fitosanitari:[rule]}
 assert.match(notes([e],file),/etichetta da riscontrare/)
 const docs=[{id:'doc',category:'Etichetta',valid_from:period.from,valid_until:period.to,reference:'V1',notebook_document_links:[{target_table:e.sourceTable,target_id:e.sourceId}]}]
 const check=()=>technicalReview([e],file,period,'p',[],true,docs)[0].notes.join(' ')
 assert.match(check(),/riscontro positivo.*292A/)
 docs.push(docs[0])
 assert.doesNotMatch(check(),/riscontro positivo/)
 assert.match(organicTreatment({...e,date:'2026-12-13'},rule,true),/alla data/)
 e.details.active_ingredient='Zolfo + altro'
 assert.match(organicTreatment(e,rule,true),/discordante/)
 Object.assign(e.details,{registration_number:'136',product_name:'ZOLFO ZETA 505',active_ingredient:'Zolfo'})
 assert.match(organicTreatment(e,rule,true),/Revocato/)
 const c={fonte:'Test',idProdotto:'i',dal:period.from,al:period.to,registroMasaf:'0047080/26',fabbricanteMasaf:'00005/06',bio:true,borlandaAmmoniacale:false}
 const date='2026-05-27'
 assert.match(organicFertilizer('BORO UNDICI','2026-02-19',{...c,registroMasaf:'0046555/26'}),/voce S MASAF 0081633.*condizioni/)
 assert.match(organicFertilizer('HUMIC','2026-09-10',{...c,fabbricanteMasaf:'02750/20',registroMasaf:'0048118/26'}),/0455681/)
 assert.match(organicFertilizer('ACTIVA SOIL',date,c),/riscontro positivo/)
 assert.match(organicFertilizer('ACTIVA SOIL',date,{...c,borlandaAmmoniacale:true}),/esclusa/)
 assert.match(organicFertilizer('ACTIVA SOIL',date,{...c,borlandaAmmoniacale:null}),/verificare/)
 assert.match(organicFertilizer('ACTIVA SOIL','2026-05-28',c),/alla data/)
 assert.match(organicFertilizer('ACTIVA SOIL',date,{...c,fabbricanteMasaf:'x'}),/discordanti/)
 assert.match(organicFertilizer('NPK 13 13 20 BTC',date,{...c,registroMasaf:'0047081/26',fabbricanteMasaf:'00012/06'}),/non ammesso/)
})

import fertilizerDecrees from '../../data/notebookFertilizerDecrees.json'
test('BIO · decreti 2026 completi, stato sincronizzato e rame su sette anni',()=>{
 const data=Object.values(fertilizerDecrees)
 assert.equal(data.length,1778)
 assert.equal(data.filter(r=>r[3]==='S').length,1118)
 assert.equal(data.filter(r=>r[3]==='N').length,660)
 const e=event('2026-12-14',2)
 const product={registration_number:'016184',name:'CUPRABLAU Z 35 WG',active_ingredient:'COPPER OXYCHLORIDE',status:'Autorizzato con procedura zonale',source_date:e.date,authorization_expires:'2029-06-30',revoked_from:null}
 Object.assign(e.details,{registration_number:'16184',product_name:product.name,active_ingredient:product.active_ingredient})
 const rule={...rules.fitosanitari[0],numero:'16184',bio:true,rameGrammiPerUnita:500}
 assert.match(organicTreatment(e,rule,true,product),/ossicloruro/)
 assert.match(organicTreatment(e,rule,true,{...product,status:'Sospeso'}),/Sospeso/)
 assert.match(organicTreatment(e,rule,true,{...product,source_date:'2026-12-13'}),/non verificabile/)
 const history=Array.from({length:29},(_,i)=>({...e,sourceId:String(i)}))
 assert.match(notes(history,{...rules,fitosanitari:[rule]}),/oltre 28/)
 assert.doesNotMatch(notes(history.slice(1),{...rules,fitosanitari:[rule]}),/oltre 28/)
 assert.match(notes(history,{...rules,fitosanitari:[{...rule,rameGrammiPerUnita:0}]}),/Rame non determinabile/)
})
