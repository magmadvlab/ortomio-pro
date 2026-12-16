import type {NotebookEntry} from './campaignNotebookService'
import type {ElaborationEntry} from './notebookOperationEntries'
import {detailOf,contextOf} from './notebookChecks'
import {registrationDeadline} from './qdcaCompliance'

export function conversionReview(entry:NotebookEntry){
  const detail=detailOf(entry.details)
  const deadline=entry.date.startsWith('2026-')?'2026-12-31':
    entry.date>='2027-01-01'?registrationDeadline(entry.date):null
  const medium=detail.medium
  if(medium==='ignoto' || (!medium && (entry.details.book_recheck || contextOf(entry.details).origin!=='recorded')))
    return {status:'Supporto da verificare',deadline}
  if(medium!=='carta')return {status:'Digitale',deadline:null}
  if(!detail.converted)return {status:'Da convertire',deadline}
  return {status:deadline && detail.converted>deadline?'Conversione tardiva':'Convertito',deadline}
}

export function isSpecialOperation(op:ElaborationEntry){
  return ['Concia sementi','Disinfestazione magazzini derrate','Trattamenti su Derrata'].includes(op.title)
}

// A work code identifies an operation in a garden on one date. Product and
// parcel are additional filters for the technical comparison, not the register.
export function treatmentWorkKey(entry:NotebookEntry){
  const code=!entry.details.book_recheck && detailOf(entry.details).workCode?.trim()
  const job=entry.details.phyto_job
  return JSON.stringify([entry.details.garden_id,entry.date,
    ...(code ? ['code',code] : typeof job==='string' && job ? ['job',job] : ['row',entry.sourceId])])
}

export function reviewTreatments(rows:NotebookEntry[],operations:ElaborationEntry[]) {
  const links=new Set<string>()
  const groups=new Set<string>()
  const conversion=new Map<string,number>()
  const pending=[]
  for(const entry of rows){
    if(entry.kind!=='Trattamento'||entry.details.voided_at)continue
    const {operationRef}=detailOf(entry.details)
    if(operationRef)links.add(operationRef)
    groups.add(treatmentWorkKey(entry))
    const {status,deadline}=conversionReview(entry)
    conversion.set(status,(conversion.get(status)??0)+1)
    if(status!=='Digitale'&&status!=='Convertito')pending.push({entry,status,deadline})
  }
  const unlinked=operations.filter(e=>isSpecialOperation(e)&&!links.has(e.sourceId))
  return {workCount:groups.size,conversion,pending,unlinked}
}
