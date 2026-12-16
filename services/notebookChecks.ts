import { preHarvestDays } from './preHarvestInterval'
import { needsMixture } from './notebookTreatmentSearch'
import { calendarDate, registrationDeadline, type Amounts } from './qdcaCompliance'
import type { NotebookRow } from './campaignNotebookService'

export type Note = Record<string,string>
function fields(value:unknown):Note {
  if(!value || typeof value!=='object' || Array.isArray(value)) return {}
  return Object.fromEntries(Object.entries(value).filter(([,v])=>typeof v==='string'))
}
export const contextOf=(row:NotebookRow)=>fields(row.book_context)
export function detailOf(row:NotebookRow):Note {
  const values=fields(row.book_detail)
  // Le percentuali esplicite hanno precedenza. Non inferire la base chimica da un rapporto NPK.
  for(const [key,column] of [['nitrogen','nitrogen_n'],['phosphorus','phosphorus_p'],['potassium','potassium_k'],['fertilizerKind','fertilizer_type']]){
    if(values[key]==null&&row[column]!=null) values[key]=String(row[column])
  }
  return values
}

export function totalApplied(row:NotebookRow):Amounts|null {
  const dose=Number(row.dosage)
  if(!(dose>0 && Number.isFinite(dose))) return null
  const area=Number(row.use_type==='sementi'?null:row.use_type==='ambiente_chiuso'
    ? row.structure_volume_m3 ? null : row.structure_surface_m2 : row.area_treated??row.area_applied)
  const mix=Number(row.mixture_liters)
  const amount=(value:number,unit:'kg'|'L')=>Number.isFinite(value)&&value>0?{value:Number(value.toPrecision(14)),unit}:null
  switch(row.dosage_unit) {
    case 'g': return amount(dose/1000,'kg')
    case 'ml': return amount(dose/1000,'L')
    case 'kg': case 'L': return amount(dose,row.dosage_unit)
    case 'g_per_liter': return amount(dose*mix/1000,'kg')
    case 'ml_per_liter': return amount(dose*mix/1000,'L')
    case 'g_per_sqm': return amount(dose*area/1000,'kg')
    case 'kg/ha': case 'kg_per_ha': return amount(dose*area/10000,'kg')
    case 'L/ha': case 'l_per_ha': return amount(dose*area/10000,'L')
    default:return null
  }
}

export function roleReminders(d:Note):string[] {
  switch(d.recordRole){
    case 'Utilizzatore':return ['Se diverso dal titolare, verifica la sottoscrizione del titolare a fine anno solare']
    case 'Delegato':return ['Verifica la delega scritta del titolare e conservala con il registro quando prevista']
    case 'Cooperativa':return ['Verifica deleghe dei soci, sottoscrizione del legale rappresentante e luogo di custodia']
    case 'CAA':return ['Verifica la notifica preventiva all’ASL competente']
    case 'Terzista con modulo':
    case 'Terzista con controfirma':
      return [d.recordRole==='Terzista con modulo'?'Il titolare annota e allega il modulo del terzista per questo intervento':
        'Il terzista annota e controfirma questo intervento. Verifica il documento allegato',
        ...(!d.client||!d.copyVersion||!d.copyDate||!d.copyReceipt||!['Accesso fornito','Copia consegnata'].includes(d.copyStatus)
          ?['Documenta accesso o copia tempestiva per il committente']:[])]
    default:return []
  }
}

export function evidenceChecks(row:NotebookRow,kind:string,day:string):string[] {
  const d=detailOf(row), ctx=contextOf(row), warnings:string[]=[]
  if(row.book_recheck) warnings.push('Rettifica eseguita. Ricontrolla le integrazioni precedenti nello storico')
  if(ctx.origin==='legacy') warnings.push('Riferimenti storici da verificare. Eventuali dati anagrafici correnti sono indicativi')
  if(ctx.origin==='unresolved') warnings.push('Azienda e appezzamento da verificare')
  const total=totalApplied(row)
  if(d.declaredTotal && (!d.totalUnit || (total && (total.unit!==d.totalUnit ||
      Math.abs(total.value-Number(d.declaredTotal))>Math.abs(total.value)*1e-9)))) warnings.push('Verifica il totale dichiarato e le unità')
  if(kind==='Trattamento'){
    const method=row.area_identification_method
    if(method==='gps'&&(!d.latitude||!d.longitude||!(Math.abs(Number(d.latitude))<=90&&Math.abs(Number(d.longitude))<=180))) warnings.push('Coordinate GPS mancanti o non valide')
    if(method==='geospaziale_pac'&&!ctx.pcg&&!d.reference) warnings.push('Riferimento del piano colturale')
    if(method==='catastale'&&!(ctx.municipality&&ctx.sheet&&ctx.parcel)&&!d.reference) warnings.push('Comune, foglio e particella da documentare')
    if(method==='altro'&&!d.reference) warnings.push('Indica il riferimento del metodo alternativo')
    if(!row.use_type||row.use_type==='superfici'){
      if(Array.isArray(row.production_unit_ids) && row.production_unit_ids.length>1 &&
        row.production_unit_ids.some(id=>!d['sqm_'+id])) warnings.push('Ripartisci la superficie trattata tra i campi')
      if(!d.cropHa) warnings.push('Estensione della coltura')
      else if(Number(row.area_treated)>Number(d.cropHa)*10000) warnings.push('Area trattata maggiore della coltura')
      else if(Number(row.area_treated)<Number(d.cropHa)*10000&&!d.fraction) warnings.push('Identifica la frazione trattata')
    }
    if(!d.labelVersion) warnings.push('Verifica etichetta e prescrizioni alla data di utilizzo')
    if(d.equipmentCheck && d.equipmentCheck<day) warnings.push('Controllo funzionale scaduto alla data di utilizzo')
    if(row.license_expiry && String(row.license_expiry)<day) warnings.push('Patentino scaduto alla data di utilizzo')
    if(needsMixture(row.dosage_unit,row.mixture_liters)) warnings.push('Volume della miscela mancante. Verifica totale e scarico')
    if((!row.use_type||row.use_type==='superfici') && preHarvestDays(row.pre_harvest_interval_days)===null) warnings.push('Intervallo di carenza sconosciuto. Verifica incompleta')
    warnings.push(...roleReminders(d))
    if(d.stockReview==='Da verificare'||(row.book_recheck && row.inventory_used && !d.stockReview)) warnings.push('Riconcilia lo scarico con la giacenza reale')
    if(d.medium==='carta'&&!d.firstNote) warnings.push('Prima annotazione da verificare')
    if(d.medium==='carta'&&!d.converted) warnings.push('Conversione elettronica da documentare')
    if(d.medium==='ignoto'||ctx.origin==='legacy'&&!d.medium) warnings.push('Supporto iniziale da verificare')
    const limit=registrationDeadline(day)
    if(limit && d.firstNote>limit) warnings.push('Prima annotazione oltre la soglia di 30 giorni')
    if(limit && day>='2027-01-01' && d.medium==='carta' && d.converted>limit) warnings.push('Conversione oltre la soglia ordinaria')
    if(day.startsWith('2026-') && d.medium==='carta' && (!d.converted || d.converted>'2026-12-31'))
      warnings.push(d.converted?'Conversione dopo il 31 dicembre 2026':'Conversione prevista entro il 31 dicembre 2026')
    if(day<'2026-01-01' && (d.medium==='carta'||d.firstNote)) warnings.push('Verifica la disciplina transitoria del pregresso')
  }
  if(kind==='Concimazione'){
    if(!d.fertilizerKind&&!row.fertilizer_type) warnings.push('Tipo di concime')
    if(!d.basis||!d.phosphorus) warnings.push('Verifica titolo di fosforo e applicabilità CGO 1')
    if(!total && !(d.declaredTotal&&d.totalUnit)) warnings.push('Quantità totale di concime')
  }
  if(kind==='Irrigazione'&&d.permitExpiry&&d.permitExpiry<day) warnings.push('Verifica concessione alla data di irrigazione')
  return warnings
}

// Il calcolo richiede un calendario confermato per il caso concreto.
export function authorityDeadline(received:string,conversion:string,holidays:string[]|null) {
  if(!holidays || !received || calendarDate(received)!==received || !conversion || calendarDate(conversion)!==conversion || received>=conversion) return null
  const cursor=new Date(received)
  for(let n=0;n<10;){
    cursor.setUTCDate(cursor.getUTCDate()+1)
    const day=cursor.toISOString().slice(0,10)
    if(day>=conversion) return conversion
    if(![0,6].includes(cursor.getUTCDay()) && !holidays.includes(day)) n++
  }
  return cursor.toISOString().slice(0,10)
}
