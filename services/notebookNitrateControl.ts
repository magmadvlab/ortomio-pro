import type {NotebookData,NotebookEntry,NotebookRow} from './campaignNotebookService'
import {detailOf} from './notebookChecks'
import {measuredAreas} from './notebookAreaReport'
import {nutrientMasses} from './notebookNutrients'

type Pass = {
  sourceTable:string; sourceId:string; date:string; kind:string
  parcelId:string; areaSqm:number|null; wholeParcel:boolean
  kg:number; hasKnown:boolean; incomplete:boolean; issues:string[]
}
type Plot = {name:string; passes:Pass[]}

const manureTypes=new Set(['manure','letame','liquame','refluo liquido','refluo zootecnico'])
function slurryNitrogen(entry:NotebookEntry,movements:Map<string,NotebookRow>) {
  let kg=0, hasKnown=false, counted=false
  const issues:string[]=[]
  const products=entry.fertilization?.products
  for (const product of products??[undefined]) {
    const analysis=product?.slurryDryAnalysis
    const raw=product ? movements.get(product.movementId) : entry.details
    if(!analysis){
      const recorded=products && products.length===1 ? entry.details : raw
      if(!recorded || (!product?.liquidSlurry && !manureTypes.has(detailOf(recorded).fertilizerKind?.trim().toLowerCase()??'')))continue
      counted=true
      const mass=nutrientMasses([recorded],entry.details.area_applied).appliedNitrogenKg
      if(mass===null)issues.push((product?.name??entry.title)+' · Massa o titolo N mancante')
      else {kg+=mass;hasKnown=true}
      continue
    }
    counted=true
    const n=nutrientMasses([{dosage:product.quantity,dosage_unit:product.unit}],entry.details.area_applied,[analysis]).appliedNitrogenKg
    if(n!==null){kg+=n;hasKnown=true;continue}
    const missing=[
      analysis.nitrogen==null?'titolo N':'',
      analysis.dryPercent==null?'sostanza secca':'',
      (product.unit==='L'||product.unit==='ml') && analysis.densityKgL==null?'densità':'',
    ].filter(Boolean)
    issues.push(product.name+' · Dati mancanti: '+missing.join(', '))
  }
  return counted?{kg,hasKnown,issues}:null
}

export function notebookNitrateControl(entries:NotebookEntry[], selectedParcel='', logs:NotebookData['fertilizer_application_logs']=[]) {
  const movements=new Map(logs.map(({notebook_details,...row})=>[String(row.id),row]))
  const plots=new Map<string,Plot>()
  const seen=new Set<string>()
  for(const entry of entries){
    if(entry.kind!=='Concimazione'||entry.details.voided_at||seen.has(entry.sourceId))continue
    seen.add(entry.sourceId)
    const result=slurryNitrogen(entry,movements)
    if(!result)continue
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
        kg:allocated?result.kg:0,hasKnown:allocated && result.hasKnown,incomplete:!allocated||result.issues.length>0,issues})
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
