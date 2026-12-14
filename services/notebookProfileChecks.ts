import type {NotebookEntry} from './campaignNotebookService'
import {computeSeedAmounts,computeStructureAmounts,computeTreatmentAmounts,missingQdcaFields} from './qdcaCompliance'
import sources from '../data/notebookSources.json'

export const guides={
 'ECO 2':[2,'Inerbimento e SAU, periodo 15/09–15/05, diserbo e lavorazioni'],
 'ECO 3':[2,'Oliveto, piano biennale, piante potate, gestione residui'],
 'ECO 4':[2,'Rotazione sulla medesima superficie, colture, difesa, residui'],
 'ECO 5':[2,'Livello 1 a riposo o livello 2 con miscuglio, semente, sfalci e difesa'],
 'Trattamenti':[1,'Registro delle superfici, usi speciali da verificare a parte'],
 'BIO':[7,'Esempio ICEA, schede materie prime, colturale e vendite'],
 'SQNPI':[4,'Adesione, piano colturale, registro e verifiche del disciplinare'],
 'Produzione integrata':[3,'Disciplina della coltura, integrazioni e deroghe'],
 'GLOBALG.A.P.':[5,'Ortofrutta, registro applicazioni e documentazione di supporto'],
 'Condizionalità':[12,'CGO e BCAA pertinenti, registri e allegati'],
 'Misura 214':[10,'Bando storico, impegno e annualità da documentare'],
 'Misura 10':[11,'Operazione PSR e periodo di impegno da documentare'],
} as const
export type Profile=keyof typeof guides
export function guide(profile:Profile){
 const [index,scope]=guides[profile]
 return {...sources[index],scope}
}
export function ecoScreen(profile:Profile,year:number,values:Record<string,number|null>){
 if(!profile.startsWith('ECO '))return []
 if(year!==2026)return ['Regole numeriche disponibili solo per la domanda 2026']
 const threshold=(key:string,limit:number)=>{
  const v=values[key]
  return key+' · '+(v==null||!Number.isFinite(v)||v<0||v>100?'dato da verificare':v<limit?'sotto soglia':'soglia raggiunta')+' ('+limit+'%)'
 }
 if(profile==='ECO 2')return [threshold('inerbimento',70),'Verificare copertura fino al 15/05/2027 e divieti annuali']
 if(profile==='ECO 3')return [threshold('potaturaBiennale',100),'Verificare piante distinte, piano e residui']
 if(profile==='ECO 4')return [values.anniRotazione==null||!Number.isInteger(values.anniRotazione)?'Durata non verificabile':values.anniRotazione<2?'Durata inferiore al biennio':'Durata almeno biennale','Verificare successione e difesa sulla stessa superficie']
 return values.livello===1?[threshold('riposoAziendale',4)]:values.livello===2?[
   values.arboree===1?threshold('coperturaApistica',70):'Verificare le condizioni specifiche del seminativo',
   'Controllare miscuglio, semente e interventi dal 01/03 al 30/09']:['Livello ECO 5 da specificare']
}
export function registerFields(entries:NotebookEntry[],profile:Profile){
 const rows=new Map<string,NotebookEntry>()
 for(const e of entries){
   if(e.kind!=='Trattamento')continue
   const key=e.sourceTable+'/'+e.sourceId
   const old=rows.get(key)
   if(!old||Number(e.details.revision_no??0)>Number(old.details.revision_no??0)||
     (e.details.voided_at&&Number(e.details.revision_no??0)===Number(old.details.revision_no??0)))rows.set(key,e)
 }
 return [...rows].filter(([,e])=>!e.details.voided_at).sort((a,b)=>a[1].date.localeCompare(b[1].date)||a[0].localeCompare(b[0])).map(([id,e])=>{
   const d=e.details
   const use=d.use_type||'superfici'
   const special=use!=='superfici'
   const fields:Record<string,unknown>={data:e.date,prodotto:d.product_name,autorizzazione:d.registration_number,
     coltura:e.crop,uso:use,identificazione:d.area_identification_method}
   if(use==='sementi'){
     const {quantity,per}=computeSeedAmounts(d)
     Object.assign(fields,{quantitaSementi:d.seed_quantity,base:per,dose:quantity?.value,unita:quantity?.unit,lottoSementi:d.seed_lot_code})
   }else if(use==='ambiente_chiuso'){
     const {quantity,basis}=computeStructureAmounts(d)
     Object.assign(fields,{struttura:d.structure_ref,dimensione:basis==='m3'?d.structure_volume_m3:d.structure_surface_m2,
       base:basis,dose:quantity?.value,unita:quantity?.unit})
   }else if(use==='superfici'){
     const {hectares,quantityPerHa}=computeTreatmentAmounts(d)
     Object.assign(fields,{appezzamento:e.productionUnits?.map(u=>u.id).join(',')||e.parcelId,
       superficie:d.surface_type,ettari:hectares,doseHa:quantityPerHa?.value,unita:quantityPerHa?.unit})
   }
   if(profile==='GLOBALG.A.P.'||profile==='SQNPI'||profile==='Produzione integrata')
     Object.assign(fields,{operatore:d.operator_name,avversita:d.target_pest,attrezzatura:d.equipment_name})
   const missing=Object.entries(fields).filter(([,v])=>!String(v??'').trim()).map(([k])=>k)
   missing.push(...missingQdcaFields(d))
   const conditional=[!special&&!d.application_time&&'ora',!d.eppo_code&&'EPPO',!special&&!d.bbch_stage&&'BBCH'].filter(Boolean)
   Object.assign(fields,{ora:d.application_time,eppo:d.eppo_code,bbch:d.bbch_stage})
   return {id,fields,revision:d.revision_no,missing,conditional,special}
 })
}


/** Working prompts only. The operator selects applicable requirements and supplies references. */
const prompts:Record<Profile,string[]>={
 'BIO':['Materie prime','Scheda colturale','Vendite'],
 'SQNPI':['Adesione e organismo di controllo','Piano di coltivazione','Registro degli interventi','Disciplinare applicato'],
 'GLOBALG.A.P.':['Autovalutazione IFA FV','Registrazioni degli interventi','Competenza operatore','Attrezzature'],
 'Condizionalità':['CGO 2 · verifica terreno e reflui','CGO 7 · impiego fitosanitari','CGO 8 · utilizzo sostenibile','BCAA applicabili'],
 'Misura 214':['Bando e azione','Annualità di impegno','Registro delle operazioni'],
 'Misura 10':['Operazione e impegno','Disciplinare della campagna','Registro delle operazioni'],
 'ECO 2':['Superfici ammissibili e inerbite','Periodo di copertura','Diserbo e lavorazioni'],
 'ECO 3':['Piano di potatura','Piante e potature del biennio','Gestione residui'],
 'ECO 4':['Successione colturale biennale','Difesa','Residui'],
 'ECO 5':['Livello e superficie','Copertura e origine sementi se pertinenti','Operazioni durante la fioritura se pertinenti'],
 'Produzione integrata':['Coltura e disciplinare','Integrazioni o deroghe','Piano di fertilizzazione','Registro dei trattamenti'],
 'Trattamenti':['Registro cronologico','Etichetta','Scheda di sicurezza (SDS)'],
}
export function suggestedProofs(profile:Profile){
 return prompts[profile].map(voce=>({voce,categoria:['Etichetta','Scheda di sicurezza (SDS)','Piano di fertilizzazione'].includes(voce)?voce:'Altra prova',riferimento:''}))
}
