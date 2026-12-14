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
