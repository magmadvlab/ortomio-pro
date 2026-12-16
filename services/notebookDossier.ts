import coverage from '../rules/notebook-coverage.json'
import { authorityDeadline } from './notebookChecks'
export const documentKinds=['Fattura','Patentino','Delega','Notifica CAA','Scheda contoterzista','Intervento controfirmato','Sottoscrizione annuale','Etichetta','Scheda di sicurezza (SDS)','Controllo funzionale','Regolazione','Piano di fertilizzazione','Analisi del terreno','Analisi di laboratorio','Verbale di ispezione','Comunicazione AMS','Mappa','Prova Agrifoto','Fotografia di campo','Altra prova','Ricevuta'] as const
export const isDocumentType=(b:Uint8Array)=>{
  if([37,80,68,70,45].every((v,i)=>b[i]===v))return 'application/pdf'
  if([137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v))return 'image/png'
  if(b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg'
  return null
}
export type Dossier = {
  received?:string;conversion?:string;holidays?:string;delivered?:string
  region:string; agency:string; intervention:string; profile:string; marker:string
  notice:string; deadline:string; declaredParcel:string; parcel:string; outcome:string; notes:string
}
export function reviewDossier(year:number,d:Dossier){
  const checks:string[]=[]
  const source=coverage.controlSources.find(rule=>rule.marker===d.marker&&rule.year===year&&rule.agency===String(d.agency??'').trim().toUpperCase())
  if(!d.profile||!d.region||!d.agency||!d.intervention)checks.push('Completa il profilo e identifica gli impegni applicabili.')
  if(d.profile==='PAC')checks.push('Verifica con il CAA condizionalità, atti regionali e deroghe. Per i concimi interessati controlla il titolo di fosforo.')
  if(d.marker==='autorita'){
    const days=d.holidays?.trim()
    const holidays=days==='nessuna'?[]:days?.split(',').map(s=>s.trim())
    const valid=holidays?.every(s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s)
    const limit=authorityDeadline(d.received??'',d.conversion??'',valid?holidays??null:null)
    checks.push(limit?'Art. 4 · Termine indicativo per richiesta elettronica anticipata '+limit:
      'Verifica richiesta anticipata, termine di conversione e festività. Prepara la consegna tempestivamente.')
  }else if(d.marker){
    if(!d.notice||!d.deadline)checks.push('Riporta protocollo e termine della comunicazione individuale.')
    if(!d.parcel||!d.declaredParcel)checks.push('Collega la parcella dichiarata all’appezzamento del Quaderno e allega la mappa.')
    if(!source)checks.push('Istruzioni AMS da verificare per organismo e campagna.')
    else if(source.agrifoto==='required'&&d.marker==='prato')checks.push('Mantenimento prato o pascolo · AGEA 121/2026, p. 51. Occorrono le foto prodotte con Agrifoto Monitoraggio. In caso di sfalcio documenta anche la destinazione dell’erba.')
    else if(d.marker==='BCAA6')checks.push('Copertura minima · AGEA 121/2026, p. 58. Agrifoto raccomandata. Verifica le prove dei 60 giorni e la finestra territoriale. Le fonti distinguono 1° e 15 settembre.')
    else checks.push('Verifica le prove ammesse per questo controllo nella comunicazione e negli allegati applicabili.')
  }
  return {version:coverage.version,source:source??null,status:'Da verificare',checks}
}
