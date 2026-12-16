import type {NotebookData,NotebookEntry,NotebookRow} from './campaignNotebookService'
import {detailOf} from './notebookChecks'
import {measuredAreas} from './notebookAreaReport'
import {nutrientMasses} from './notebookNutrients'

type Pass = {
  sourceTable:string; sourceId:string; date:string; kind:string
  parcelId:string; areaSqm:number|null; wholeParcel:boolean
  kg:number; hasKnown:boolean; incomplete:boolean; issues:string[]; reviews:string[]
}
type Plot = {name:string; passes:Pass[]}

export function fertilizerMovements(logs:NotebookData['fertilizer_application_logs']=[]){
  const movements=new Map<string,NotebookRow>()
  for(const log of logs){
    const {notebook_details:snapshot,...row}=log
    // The operation snapshot describes all products. Each row has its own mass and grade.
    if(snapshot && !row.notebook_operation_id)continue
    movements.set(String(row.id),row)
  }
  return movements
}

const manureTypes=new Set(['manure','letame','liquame','refluo liquido','refluo zootecnico'])
const possibleManure=/letam|liquam|reflu|effluent|pollin|digestat|deiezion|stallatic|zootecnic|manure|slurry|miscela/i

export function slurryNitrogen(entry:Pick<NotebookEntry,'sourceId'|'title'|'details'|'fertilization'>,movements:Map<string,NotebookRow>) {
  let kg=0, hasKnown=false, counted=false
  const issues:string[]=[], reviews:string[]=[]
  const products=entry.fertilization?.products
  const detail=detailOf(entry.details)
  for(const product of products??[undefined]){
    const id=product?.movementId??entry.sourceId
    const name=product?.name??entry.title
    const analysis=product?.slurryDryAnalysis
    const raw=movements.get(id)
    const recorded=!products || products.length===1 ? entry.details :
      raw?.notebook_operation_id===entry.sourceId ? raw : undefined
    if(recorded?.voided_at)continue
    const label=name+' ['+id+']'
    const status=detail['nClass_'+id]
    const origin=detail['nOrigin_'+id], source=detail['nSource_'+id], date=detail['nDate_'+id]
    const reviewed=status && origin && source && date && !entry.details.book_recheck
    if(reviewed)reviews.push([label,status,origin,source,date].join(' · '))
    if(reviewed && status==='Escluso')continue
    const kind=recorded ? detailOf(recorded).fertilizerKind?.trim().toLowerCase() : ''
    const explicit=!!(product?.liquidSlurry || analysis || recorded?.fertilizer_type==='manure')
    const legacy=manureTypes.has(kind??'')
    const candidate=legacy || (products && (!kind || kind==='organic')) || possibleManure.test(name+' '+kind) ||
      (kind && !['organic','mineral','minerale','chemical','synthetic','inorganic'].includes(kind))
    if(!status && !explicit && !candidate && recorded)continue
    counted=true
    // Exact historic categories remain usable. A longer label or product
    // name never promotes an unknown category into a confirmed one.
    const pending=status ? !reviewed || status!=='Refluo' : !explicit && (!legacy || !!products)
    if(pending){
      issues.push(label+' · Classificazione da confermare'+(kind?' ('+kind+')':''))
      // An exact historic label supports a provisional mass only.
      if(!legacy || status)continue
    }
    if(!status && legacy && !explicit)reviews.push(label+' · Categoria storica · '+kind)
    if(!analysis || !product){
      const mass=nutrientMasses([recorded],entry.details.area_applied).appliedNitrogenKg
      if(mass===null)issues.push(label+' · Massa o titolo N mancante')
      else {kg+=mass;hasKnown=true}
      continue
    }
    const n=nutrientMasses([{dosage:product.quantity,dosage_unit:product.unit}],entry.details.area_applied,[analysis]).appliedNitrogenKg
    if(n!==null){kg+=n;hasKnown=true;continue}
    const missing=[
      analysis.nitrogen==null?'titolo N':'',
      analysis.dryPercent==null?'sostanza secca':'',
      (product.unit==='L'||product.unit==='ml') && analysis.densityKgL==null?'densità':'',
    ].filter(Boolean)
    issues.push(label+' · Dati mancanti: '+missing.join(', '))
  }
  return {counted,kg,hasKnown,issues,reviews}
}

export function notebookNitrateControl(entries:NotebookEntry[], selectedParcel='', logs:NotebookData['fertilizer_application_logs']=[]) {
  const movements=fertilizerMovements(logs)
  const plots=new Map<string,Plot>()
  const seen=new Set<string>()
  for(const entry of entries){
    if(entry.kind!=='Concimazione'||entry.details.voided_at||seen.has(entry.sourceId))continue
    seen.add(entry.sourceId)
    const result=slurryNitrogen(entry,movements)
    if(!result.counted)continue
    const units=entry.productionUnits?.length ? entry.productionUnits : [{id:entry.parcelId,name:entry.parcel||'Appezzamento da identificare'}]
    const allocated=units.length===1 && !!units[0].id
    for(const unit of units){
      if(selectedParcel && selectedParcel!==unit.id)continue
      const group=plots.get(unit.id)??{name:unit.name,passes:[]}
      const area=entry.details.area_applied
      const issues=[...result.issues]
      if(!allocated)issues.push('Ripartizione per appezzamento mancante')
      if(typeof area!=='number'||area<=0)issues.push('Superficie effettiva mancante')
      group.passes.push({sourceTable:entry.sourceTable,sourceId:entry.sourceId,date:entry.date,kind:entry.kind,parcelId:unit.id,
        areaSqm:allocated && typeof area==='number' && area>0 ? area : null,
        wholeParcel:entry.fertilization?.wholeParcel===true || entry.details.wholeParcel===true,
        kg:allocated?result.kg:0,hasKnown:allocated && result.hasKnown,incomplete:issues.length>0,issues,reviews:result.reviews})
      plots.set(unit.id,group)
    }
  }
  return [...plots].map(([id,{name,passes}])=>{
    const kg=passes.reduce((sum,pass)=>sum+pass.kg,0)
    const measured=measuredAreas(passes)
    const area=measured?.measured===passes.length?measured.unique:null
    const incomplete=passes.some(pass=>pass.incomplete)
    return {id,name,passes,kg,hasKnown:passes.some(p=>p.hasKnown),area,incomplete,kgPerHa:area && !incomplete ? kg*10000/area : null}
  }).sort((a,b)=>a.name.localeCompare(b.name,'it'))
}
