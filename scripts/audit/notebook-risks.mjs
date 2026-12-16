// Run with node --import tsx. Each negative is a proposed product safeguard, not a legal finding.
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {harvestWarnings} from '../../services/campaignNotebookService.ts'
import {technicalReview,applicationDocs} from '../../services/notebookTechnicalReview.ts'
import {notebookNitrateControl} from '../../services/notebookNitrateControl.ts'
import {evidenceChecks,authorityDeadline,roleReminders} from '../../services/notebookChecks.ts'
import {canCopyProduct} from '../../services/ministryCatalog.ts'
import {stockAlerts,visibleLots} from '../../services/notebookStock.ts'
import {retentionReview} from '../../services/registrationReminders.ts'
import {canLinkReading} from '../../services/notebookMonitoring.ts'
import {organicTreatment} from '../../services/notebookOrganicReview.ts'
import {evidenceIndex} from '../../services/notebookEvidenceIndex.ts'
import {nutrientMasses} from '../../services/notebookNutrients.ts'
const results=[]
function probe(key,test,expected,actual,risk=''){
 const same=JSON.stringify(expected)===JSON.stringify(actual)
 const id='A'+String(results.length+1).padStart(2,'0')
 results.push({id,key,test,expected,actual,same,risk:same?'':risk||'DA RIVEDERE'})
 if(!same)console.log(id,key,test,expected,actual,risk)
}
const interval='2026-04-04'
const period={from:'2026-01-01',to:'2026-12-31'}
const base={kind:'Trattamento',sourceTable:'treatment_register',parcelId:'p',parcel:'Est',crop:'Mela',date:interval,sourceId:'a',title:'Prova',warnings:[],details:{registration_number:'000017',dosage:1,dosage_unit:'kg_per_ha',area_treated:10000,registered_parcel_sqm:10000,target_pest:'A',pre_harvest_interval_days:7}}
const entry=(patch={},fields={})=>({...base,...fields,details:{...base.details,...patch}})
const harvest={...base,kind:'Raccolta',sourceTable:'harvest_logs',sourceId:'h',date:'2026-04-05',details:{}}
const warnings=(t,h)=>harvestWarnings([t,h],2026).length
probe('ORT','Raccolta nel periodo di carenza',1,warnings(base,harvest))
probe('ORT','Raccolta al limite documentato',0,warnings(base,{...harvest,date:'2026-04-11'}))
probe('ORT','Raccolta antecedente',0,warnings(base,{...harvest,date:'2026-04-03'}))
probe('ORT','Carenza sconosciuta sulla stessa area',1,warnings(entry({pre_harvest_interval_days:null}),harvest))
probe('ORT','Carenza espressamente nulla',0,warnings(entry({pre_harvest_interval_days:0}),harvest))
probe('ORT','Raccolta senza area, segnalare la verifica sospesa',1,warnings(base,{...harvest,parcelId:'',parcel:''}),'R1')
probe('ORT','Raccolta di altro campo noto',0,warnings(base,{...harvest,parcelId:'q'}))
probe('ORT','Annullamento del trattamento',0,warnings(entry({voided_at:interval}),harvest))
probe('ORT','Raccolta su campo comune tra più unità',1,warnings(entry({},{parcelId:'',productionUnits:[{id:'p'},{id:'q'}]}),harvest))
const official={name:'Esempio',registration_number:'000017',status:'Autorizzato',authorization_expires:'2026-09-10',revoked_from:null,active_ingredient:'Prova',source_date:interval}
const copy=patch=>canCopyProduct({...official,...patch},interval)
probe('ORT','Scheda valida per la precompilazione',true,copy({}))
probe('ORT','Scheda revocata alla data selezionata',false,copy({revoked_from:interval}))
probe('ORT','Formulato con autorizzazione scaduta',false,copy({authorization_expires:'2026-04-03'}))
probe('ORT','Stato sospeso',false,copy({status:'Sospeso'}))
probe('ORT','Identità senza principio attivo',false,copy({active_ingredient:null}))
probe('ORT','Manca il termine di autorizzazione',false,copy({authorization_expires:null}))
probe('ORT','Lotto scaduto con scheda valida',true,stockAlerts({expiry_date:'2026-02-01'},official,interval).includes('Lotto scaduto'))
probe('ORT','Ricerca da sostanza attiva del catalogo su lotto aziendale',1,visibleLots([{registration_number:'17',quantity:1}],'prova',false,new Map([['000017',official]])).length)
const rule={fonte:'Test',numero:'17',dal:'2019-01-01',al:'2026-12-31',avversita:'A',coltura:'Mela',unita:'kg',minHa:1,maxHa:2,maxAnnoHa:3,passaggiAnno:2,giorni:7,rameGrammiPerUnita:250,ammesso:true,bio:false,etichetta:'V1',sds:null}
const config={orto:'g',storicoDal:'2019-01-01',piani:[],concimi:[],fitosanitari:[rule]}
const review=(events=[base],patch={},more={})=>technicalReview(events,{...config,fitosanitari:[{...rule,...patch}],...more},period).at(-1).notes.join('|')
probe('VIT','Coltura estranea al modello',true,review([entry({},{crop:'Vite'})]).includes('Uso non verificabile'))
probe('VIT','Avversità non prevista',true,review([entry({target_pest:'B'})]).includes('Uso non verificabile'))
probe('VIT','Etichetta fuori periodo',true,review([base],{al:'2026-04-03'}).includes('Uso non verificabile'))
probe('VIT','Due versioni concorrenti della fonte',true,review([base],{},{fitosanitari:[rule,rule]}).includes('Uso non verificabile'))
probe('VIT','Uso escluso dalla fonte tecnica',true,review([base],{ammesso:false}).includes('Uso non ammesso'))
probe('VIT','Dose oltre la soglia della fonte di prova',true,review([entry({dosage:4})]).includes('fuori intervallo'))
probe('VIT','Unità di misura non confrontabili',true,review([entry({dosage_unit:'L'})]).includes('Dose non verificabile'))
const dated=(id,date)=>entry({dosage:2},{sourceId:id,date})
const repeated=[base,dated('b','2026-04-10'),dated('c','2026-04-12')]
probe('VIT','Tre passaggi contro un limite sintetico di due',true,review(repeated).includes('Passaggi registrati nell’anno 3 · limite superato'))
probe('VIT','Cumulo del prodotto oltre il limite annuo',true,review(repeated).includes('Dose annua 5 kg/ha · limite superato'))
probe('VIT','Due impieghi troppo ravvicinati',true,review(repeated).includes('Intervallo insufficiente'))
const portions=['Nord','Sud'].map((fraction,i)=>entry({area_treated:5000,book_detail:{workCode:'X',cropHa:'1',fraction}},{sourceId:'s'+i}))
const split=review(portions)
probe('VIT','Codice comune su due porzioni dello stesso passaggio',1,Number(split.match(/nell’anno (\d+)/)?.[1]),'R2')
probe('VIT','Porzioni disgiunte, nessun intervallo automatico tra le due righe',false,split.includes('Intervallo insufficiente'),'R2')
probe('VIT','Due lavori distinti lo stesso giorno',true,review([base,dated('b',interval)]).includes('nell’anno 2'))
const multi=entry({book_detail:{workCode:'TEST',sqm_p:'4000',sqm_q:'6000'}},{parcelId:'',productionUnits:[{id:'p',name:'Est'},{id:'q',name:'Ovest'}]})
probe('REG','Due quote complete, riconoscere la ripartizione nel confronto',false,review([multi]).includes('Storico non ripartibile'),'R3')
probe('REG','Nessuna quota, segnalazione specifica',true,evidenceChecks({...multi.details,production_unit_ids:['p','q'],book_detail:{}},'Trattamento',interval).some(v=>v.includes('Ripartisci')))
probe('REG','Quote complete nel controllo dei campi obbligatori',false,evidenceChecks({...multi.details,production_unit_ids:['p','q']},'Trattamento',interval).some(v=>v.includes('Ripartisci')))
probe('BIO','Fonte con esclusione del biologico',true,review().includes('BIO non ammesso'))
probe('BIO','Estratto mancante, nessuna conferma biologica',true,review([base],{bio:true}).includes('BIO non verificabile'))
probe('BIO','Titolo di rame assente',true,review([base],{rameGrammiPerUnita:null}).includes('Rame non determinabile'))
probe('BIO','Titolo zero incompatibile con principio attivo',true,review([entry({active_ingredient:'Rame'})],{rameGrammiPerUnita:0}).includes('Rame non determinabile'))
probe('BIO','Storico breve sul rame',true,review([base],{},{storicoDal:'2025-01-01'}).includes('Rame non determinabile'))
probe('BIO','Controllo cumulativo di prova dal 2020',true,review([base],{rameGrammiPerUnita:250}).includes('Rame dal 2020-01-01 · 0,25'))
const manure=(kind,patch={},id='f')=>({...base,sourceTable:'fertilizer_application_logs',kind:'Concimazione',sourceId:id,details:{area_applied:10000,nitrogen_n:2,dosage:100,dosage_unit:'kg',wholeParcel:true,book_detail:{fertilizerKind:kind},...patch}})
const nitrate=(...items)=>notebookNitrateControl(items)
for(const name of ['letame','liquame','Letame bovino','liquame bovino','pollina','digestato da classificare']){
 probe('ZOO','Includere o chiedere classificazione per «'+name+'»',1,nitrate(manure(name)).length,'R4')
}
probe('ZOO','Voce minerale esclusa dal prospetto dei reflui',0,nitrate(manure('minerale')).length)
probe('ZOO','Titolo di azoto ignoto',true,nitrate(manure('liquame',{nitrogen_n:null}))[0].incomplete)
probe('ZOO','Titolo di azoto zero',0,nitrate(manure('liquame',{nitrogen_n:0}))[0].kg)
probe('ZOO','Doppione della stessa riga',2,nitrate(manure('liquame'),manure('liquame'))[0].kg)
probe('ZOO','Riepilogo misto, evitare un totale parziale senza avviso',true,nitrate(manure('liquame'),manure('liquame bovino',{},'b'))[0].incomplete,'R4')
probe('ZOO','Annullamento di una riga di reflui',0,nitrate(manure('liquame',{voided_at:interval})).length)
const check=(book_detail,raw={})=>evidenceChecks({...base.details,book_detail,...raw},'Trattamento',interval).join('|')
probe('COO','Patentino scaduto alla data del trattamento',true,check({},{license_expiry:'2026-01-02'}).includes('Patentino scaduto'))
probe('COO','Controllo funzionale scaduto',true,check({equipmentCheck:'2026-04-03'}).includes('Controllo funzionale scaduto'))
probe('COO','Evidenza CAA',true,roleReminders({recordRole:'CAA'}).join('').includes('ASL'))
probe('COO','Evidenza dei soci della cooperativa',true,roleReminders({recordRole:'Cooperativa'}).join('').includes('deleghe'))
probe('COO','Terzista senza ricevuta di copia',true,roleReminders({recordRole:'Terzista con modulo'}).join('').includes('committente'))
probe('COO','Conversione 2026 oltre il termine',true,check({medium:'carta',converted:'2027-01-01'}).includes('dopo il 31 dicembre'))
probe('COO','Prima annotazione oltre 30 giorni',true,check({firstNote:'2026-05-05'}).includes('oltre la soglia'))
probe('COO','Richiesta anticipata prima di una conversione imminente','2026-12-31',authorityDeadline('2026-12-28','2026-12-31',[]))
probe('COO','Calendario dei giorni lavorativi non confermato',null,authorityDeadline('2026-06-02','2026-12-31',null))
probe('COO','Soglia di conservazione ancora attiva',false,retentionReview(2026,'2029-12-31').review)
probe('COO','Dopo il minimo richiedere riesame',true,retentionReview(2026,'2030-01-01').review)
const link=(date,parcel='p',crop='Mela')=>canLinkReading({kind:'rilievo',date,parcel,crop},{date:interval,parcel:'p',crop:'Mela'})
probe('VIT','Rilievo futuro non collegabile',false,link('2026-04-10'))
probe('VIT','Rilievo di altro campo',false,link(interval,'q'))
probe('VIT','Rilievo di altra coltura',false,link(interval,'p','Vite'))
probe('VIT','Rilievo coerente',true,link(interval))
const label={id:'a',category:'Etichetta',reference:'V1',valid_from:'2026-03-01',valid_until:'2026-05-01',notebook_document_links:[{target_table:'treatment_register',target_id:'a'}]}
const labels=docs=>applicationDocs(docs,base,'V1','S1')
probe('VIT','Etichetta valida e collegata','a',labels([label])[0].id)
probe('VIT','Etichetta senza inizio validità',null,labels([{...label,valid_from:null}])[0].id)
probe('VIT','Documento collegato a un intervento diverso',null,labels([{...label,notebook_document_links:[{target_table:'treatment_register',target_id:'b'}]}])[0].id)
probe('VIT','Versioni della stessa etichetta sovrapposte',null,labels([label,{...label,id:'b'}])[0].id)
probe('VIT','Scheda di sicurezza con riferimento distinto','s',labels([label,{...label,id:'s',category:'Scheda di sicurezza (SDS)',reference:'S1'}])[1].id)
const sulfur=entry({product_name:'Esempio',active_ingredient:'ZOLFO'})
const auth={...official,active_ingredient:'SULPHUR (ZOLFO)'}
const bio=(patch,attached=true)=>organicTreatment(sulfur,{...rule,bio:true},attached,{...auth,...patch})
probe('BIO','Identità ministeriale discordante',true,bio({name:'Altra'}).includes('discordante'))
probe('BIO','Composizione diversa a numero costante',true,bio({active_ingredient:'Diversa'}).includes('composizione discordante'))
probe('BIO','Prodotto sospeso nel riscontro biologico',true,bio({status:'Sospeso'}).includes('stato ministeriale Sospeso'))
probe('BIO','Etichetta assente sullo zolfo',true,bio({},false).includes('etichetta da riscontrare'))
probe('BIO','Estratto di un altro giorno',true,bio({source_date:'2026-04-03'}).includes('non verificabile'))
const plan={regione:'Lombardia',appezzamento:'p',zona:'ZVN',dal:period.from,al:period.to,pianoNRefluiHa:5,limiteNRefluiHa:3,fonte:'Test regionale'}
const site={region:'Lombardia',zone:'ZVN',note:'Test sintetico'}
const compare=(plans,where,patch={})=>technicalReview([manure('liquame',patch)],{...config,piani:plans},period,'p',[],true,[],where).find(r=>r.event==='N/p').notes.join('|')
probe('REG','Cartografia ed edizione dello stesso territorio',true,compare([plan],site).includes('Entro il limite'))
probe('REG','Regione diversa a parità di zona',true,compare([plan],{...site,region:'Emilia-Romagna'}).includes('sospeso'))
probe('REG','Zona ordinaria e vulnerabile in conflitto',true,compare([plan],{...site,zone:'ZO'}).includes('sospeso'))
probe('REG','Piano in vigore solo per una parte della campagna',false,compare([{...plan,dal:'2026-05-01'}],site).includes('Entro il limite'))
probe('REG','Due piani sullo stesso periodo senza scelta univoca',false,compare([plan,plan],site).includes('Entro il limite'))
probe('REG','Cartografia non fornita, avviso esplicito',true,compare([plan],undefined).includes('senza verifica geografica'))
probe('REG','Superamento del limite della fonte di prova',true,compare([plan],site,{nitrogen_n:4}).includes('Limite della fonte superato'))
probe('REG','Zona non identificata in cartografia',true,compare([plan],{note:'Zona ignota'}).includes('sospeso'))
const nutrients=patch=>nutrientMasses([{dosage:100,dosage_unit:'kg',...patch}],10000)
probe('ZOO','Massa di azoto da grammi',1,nutrients({dosage:10000,dosage_unit:'g',nitrogen_n:10}).appliedNitrogenKg)
probe('ZOO','Calcolo con titolo oltre il cento per cento',null,nutrients({nitrogen_n:101}).appliedNitrogenKg)
probe('ZOO','Manca la base del fosforo dichiarato',null,nutrients({book_detail:{phosphorus:'10'}}).appliedPhosphorusKg)
probe('ZOO','P elementare esplicito',10,nutrients({book_detail:{phosphorus:'10',basis:'P'}}).appliedPhosphorusKg)
probe('ZOO','P da anidride fosforica senza doppia conversione',4.36,Number(nutrients({book_detail:{phosphorus:'10',basis:'P2O5'}}).appliedPhosphorusKg.toFixed(2)))
probe('ZOO','Potassio documentato a zero',0,nutrients({potassium_k:0}).appliedPotassiumKg)
probe('ZOO','Litri privi di massa dichiarata',null,nutrients({nitrogen_n:2,dosage_unit:'L'}).appliedNitrogenKg)
const inspection={id:'aaaaaaaa-0000-4000-8000-000000000001',date:interval,finding:'Anomalia rilevata',notes:'Prova',parcel:'p'}
const document={id:'bbbbbbbb-0000-4000-8000-000000000001',category:'Analisi di laboratorio',sha256:'a'.repeat(64),supersedes:null,createdAt:interval,path:'riservato'}
const ref={target_table:'notebook_monitoring_register',target_id:inspection.id,event_kind:'Ispezione',document}
const index=(checks,links,rows=[])=>evidenceIndex({inspections:checks,links},rows,period)
probe('COO','Referto collegato a ispezione nel periodo',1,index([inspection],[ref]).documents.length)
probe('COO','Referto di ispezione fuori campagna',0,index([{...inspection,date:'2025-12-31'}],[ref]).documents.length)
probe('COO','Evento con ID corretto ma tipo errato',0,index([inspection],[{...ref,event_kind:'Trattamento'}]).links.length)
probe('COO','Percorso di archivio escluso dal fascicolo',false,JSON.stringify(index([inspection],[ref])).includes('riservato'))
probe('COO','Referto su ispezione e trattamento, documento unico',1,index([inspection],[ref,{...ref,target_table:'treatment_register',target_id:'a',event_kind:'Trattamento'}],[base]).documents.length)
let malformed=false
try{ index([inspection],[{...ref,document:{...document,sha256:'xyz'}}]) }catch{malformed=true}
probe('COO','Impronta del referto non valida respinta',true,malformed)
probe('COO','Scadenza anticipata con un festivo aggiuntivo','2026-06-16',authorityDeadline('2026-06-01','2026-07-01',['2026-06-02']))
probe('COO','Supporto cartaceo senza prima annotazione',true,check({medium:'carta'}).includes('Prima annotazione da verificare'))
probe('COO','Sottoscrizione del titolare da riesaminare',true,roleReminders({recordRole:'Utilizzatore'}).join('').includes('sottoscrizione'))
writeFileSync(join(process.env.AUDIT_DIR,'risks.json'),JSON.stringify(results,null,2))
console.log(results.length,'prove,',results.filter(x=>!x.same).length,'scostamenti')
if(results.some(x=>!x.same))process.exitCode=1
