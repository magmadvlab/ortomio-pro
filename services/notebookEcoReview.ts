import type {Profile} from './notebookProfileChecks'
import sources from '../data/notebookSources.json'
import type {reviewDossier} from './notebookDossierReview'

export const ecoEdition='DM 660087 · coordinato 30/06/2026'
const questions={
 'ECO 2':['inerbimento','arboree','stessaSuperficie','coperturaContinua','senzaDiserboChimico','senzaLavorazioni','gestioneSoloMeccanica','senzaEco5Arboree'],
 'ECO 3':['potaturaBiennale','pianteHa','olivetoPaesaggistico','pianoPotatura','potaturaNovembreAprile','secondaDomanda','senzaBruciatura','mantenimentoAnnoSuccessivo'],
 'ECO 4':['anniRotazione','casoAutomatico','stessaSuperficie','miglioratriceORinnovo','difesaLeguminoseForaggere','difesaRinnovo','residuiInterrati','zootecniaOConservativa'],
 'ECO 5':['livello','quotaAmmissibile','seminativi','senzaEco4','arboree','coperturaApistica','ettariContigui','larghezzaM','sementeCertificata','specieAmmesse','senzaSfalcioGerminazioneFioritura','controlloInfestanti','difesaFioritura','integrataRestoAnno','senzaEco2','fasciaNecessaria','fasciaM']
} as const
export function ecoMeasures(profile:Profile){
 if(!(profile in questions))return
 return Object.fromEntries([...questions[profile as keyof typeof questions],'deroga'].map(k=>[k,null]))
}
type Measures=Record<string,number|null>
export function ecoScreen(p:Profile,year:number,v:Measures,at?:string){
 if(!p.startsWith('ECO '))return []
 if(year!==2026)return ['Regole numeriche disponibili solo per la domanda 2026']
 const lines:string[]=[]
 const min=(k:string,n:number,max=Infinity,integer=false)=>{
   const x=v[k]
   const invalid=x==null||!Number.isFinite(x)||x<0||x>max||(integer&&!Number.isInteger(x))
   lines.push(k+' · '+(invalid?'dato da verificare':x<n?'sotto soglia':'soglia raggiunta')+' ('+n+')')
 }
 const flags=(...keys:string[])=>keys.forEach(k=>lines.push(k+' · '+(v[k]===1?'dichiarato':v[k]===0?'criticità dichiarata':'da verificare')))
 if(p==='ECO 2'){
   min('inerbimento',70,100)
   flags(...questions[p].slice(1))
   lines.push('Controllare rapporto SAU SIPA e periodo 15/09/2026 - 15/05/2027'+(!at||at<'2027-05-15'?' ancora da completare':''))
 }
 if(p==='ECO 3'){
   min('potaturaBiennale',100,100)
   min('pianteHa',60,300)
   if(v.pianteHa!=null&&(v.pianteHa<60||v.pianteHa>300))lines.push('Densità fuori fascia ordinaria, controllare atto territoriale e paesaggio')
   flags(...questions[p].slice(2))
   lines.push('Contare ciascuna pianta una sola volta nel biennio e controllare il tipo di potatura')
 }
 if(p==='ECO 4'){
   if(v.casoAutomatico===1)lines.push('Verificare pluriennali, erbe e foraggere erbacee o riposo')
   else{
     min('anniRotazione',2,Infinity,true)
     flags('stessaSuperficie','miglioratriceORinnovo')
     lines.push('Controllare colture 15 maggio - 30 novembre e allegato VIII')
   }
   flags('difesaLeguminoseForaggere','difesaRinnovo')
   if(v.zootecniaOConservativa===1)lines.push('Riscontrare esenzione zootecnica o tecnica conservativa')
   else flags('residuiInterrati')
 }
 if(p==='ECO 5'){
   if(v.livello===1){
     min('quotaAmmissibile' in v?'quotaAmmissibile':'riposoAziendale',4,100)
     flags('seminativi','senzaEco4')
     lines.push('Quota sui seminativi aziendali. Riscontrare superfici improduttive ed elementi del paesaggio nuovi, senza sovrapposizioni')
   }else if(v.livello===2){
     min('ettariContigui',0.25)
     min('larghezzaM',20)
     flags('sementeCertificata','specieAmmesse','senzaSfalcioGerminazioneFioritura','controlloInfestanti','difesaFioritura')
     if(v.arboree===1){
       min('coperturaApistica',70,100)
       flags('integrataRestoAnno','senzaEco2')
       lines.push('Controllare entrambe le fioriture e divieto di diserbo chimico')
     }else if(v.arboree===0){
       if(v.fasciaNecessaria===1){
         min('fasciaM',3)
         if(Number(v.fasciaM)>5)lines.push('Fascia pagabile al massimo 5 m')
       }else if(v.fasciaNecessaria!==0)lines.push('Verificare distanza dalle colture limitrofe')
       lines.push('Controllare divieti fino a fine fioritura anche sulla fascia')
     }else lines.push('Specificare arboree o seminativo')
   }else lines.push('Livello ECO 5 da specificare')
 }
 if(v.deroga!==0)lines.push('Verificare applicabilità di deroghe e provvedimenti. Nessun superamento automatico delle criticità')
 return lines
}

export function ecoReview({m,checks}:ReturnType<typeof reviewDossier>,at:string){
 if(!m.profilo.startsWith('ECO '))return []
 if(m.campagna!==2026||m.versione!==ecoEdition||m.fonte!==sources[2].url||at<'2026-06-30'||at>'2026-12-31')
   return ['Modello documentale fuori edizione. Nessuna soglia applicata.']
 const lines=ecoScreen(m.profilo,m.campagna,m.misure??{},at)
 for(const key of Object.keys(ecoMeasures(m.profilo)??{})){
   if(key==='deroga'?m.misure?.deroga===0:!lines.some(l=>l.startsWith(key+' · '))&&m.misure?.[key]!==1)continue
   const docs=checks.filter(c=>c.voce===key)
   lines.push('Prova '+key+' · '+(docs.length===1?docs[0].esito:docs.length?'riferimenti ambigui':'voce omessa'))
 }
 return lines
}
