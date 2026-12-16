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

export function reviewTreatments(rows:NotebookEntry[],operations:ElaborationEntry[]) {
  const links=new Set<string>()
  const groups=new Set<string>()
  const conversion=new Map<string,number>()
  const pending=[]
  for(const entry of rows){
    if(entry.kind!=='Trattamento'||entry.details.voided_at)continue
    const {workCode,operationRef}=detailOf(entry.details)
    if(operationRef)links.add(operationRef)
    groups.add(typeof entry.details.phyto_job==='string' ? entry.details.phyto_job : workCode?entry.date+'/'+workCode:entry.sourceId)
    const {status,deadline}=conversionReview(entry)
    conversion.set(status,(conversion.get(status)??0)+1)
    if(status!=='Digitale'&&status!=='Convertito')pending.push({entry,status,deadline})
  }
  const unlinked=operations.filter(e=>isSpecialOperation(e)&&!links.has(e.sourceId))
  return {workCount:groups.size,conversion,pending,unlinked}
}
