import {buildEntries, matchesNotebookParcel, type NotebookData, type NotebookEntry} from './campaignNotebookService'
import {operationEntries} from './notebookOperationEntries'
import {nutrientMasses} from './notebookNutrients'
import {inCampaign, type CampaignPeriod} from './notebookCampaign'
import type {ProductionCycle} from './productionCycleRegister'

export type MemoryFilter = {
  period:CampaignPeriod; parcel?:string; row?:string; phase?:string
  cycle?:ProductionCycle; cycles?:ProductionCycle[]; today:string
}
export function seasonFacts(data:NotebookData) {
  const movements=new Map((data.fertilizer_application_logs??[]).map(({notebook_details,...row})=>[String(row.id),row]))
  const unique=new Map<string,NotebookEntry>()
  for(const entry of [...buildEntries(data),...operationEntries(data)]) {
    if(entry.kind==='Operazione'||entry.details.voided_at || entry.details.completed===false ||
       !['Irrigazione','Concimazione','Trattamento','Raccolta'].includes(entry.kind))continue
    unique.set([entry.sourceTable,entry.sourceId,entry.kind].join('/'),{...entry,kind:entry.kind})
  }
  return [...unique.values()].map(entry=>{
    const d=entry.details
    const products=entry.fertilization?.products
    const nutrients=entry.kind==='Concimazione'?nutrientMasses(products?products.map(p=>{
      const row=movements.get(p.movementId)
      return row?.notebook_operation_id===entry.sourceId?row:undefined
    }):[d],d.area_applied,products?.map(p=>p.slurryDryAnalysis)):null
    const amount=Number(d.liters_applied??d.quantity)
    const valid=Number.isFinite(amount)&&amount>0
    const liters=entry.kind==='Irrigazione'&&valid?
      d.liters_applied!=null||d.unit==='L'?amount:d.unit==='m³'?amount*1000:null:null
    const yieldKg=entry.kind==='Raccolta'&&valid?
      d.unit==='kg'?amount:d.unit==='g'?amount/1000:null:null
    return {entry,nutrients,liters,yieldKg}
  }).sort((a,b)=>a.entry.date.localeCompare(b.entry.date))
}

export type SeasonFact=ReturnType<typeof seasonFacts>[number]
export function seasonSummary(facts:SeasonFact[],filter:MemoryFilter){
  const {period,row,phase,cycle,cycles=[],today}=filter
  const parcel=cycle?.parcel||filter.parcel
  let ambiguous=0
  const selected=facts.filter(({entry:e})=>{
    if(e.date>today||!inCampaign(e.date,period))return false
    if(phase&&String(e.details.bbch_stage??'')!==phase)return false
    if(row&&e.details.field_row_id!==row)return false
    if(parcel&&!matchesNotebookParcel(e,parcel))return false
    if(parcel&&(e.productionUnits?.length??0)>1){ambiguous++;return false}
    if(cycle){
      if(e.date<cycle.fields.start||e.date>cycle.fields.end)return false
      const candidates=cycles.filter(c=>c.parcel===parcel&&c.fields.start<=e.date&&c.fields.end>=e.date&&
        (!e.crop||c.fields.crop?.trim().toLowerCase()===e.crop.trim().toLowerCase()))
      if(candidates.length!==1||candidates[0].id!==cycle.id){ambiguous++;return false}
    }
    return true
  })
  const total=(kind:string,read:(f:SeasonFact)=>number|null|undefined)=>{
    const values=selected.filter(f=>f.entry.kind===kind).map(read)
    return !values.length||values.some(v=>v==null||!Number.isFinite(v))?null:
      values.reduce<number>((sum,n)=>sum+Number(n),0)
  }
  const liters=total('Irrigazione',f=>f.liters)
  const kg=total('Raccolta',f=>f.yieldKg)
  return {selected,ambiguous,liters,kg,litersPerKg:liters!=null&&kg?liters/kg:null,
    N:total('Concimazione',f=>f.nutrients?.appliedNitrogenKg),
    P:total('Concimazione',f=>f.nutrients?.appliedPhosphorusKg),
    K:total('Concimazione',f=>f.nutrients?.appliedPotassiumKg),
    treatments:selected.filter(f=>f.entry.kind==='Trattamento').length}
}

// Net soil water is a separate estimate. Never subtract a past season's gross
// distribution from a new turn, or use one observation in two periods.
export function netWater(input:{et:number;kc:number;rain:number;rainPct:number;reserve:number}){
  const {et,kc,rain,rainPct,reserve}=input
  if(![et,kc,rain,rainPct,reserve].every(n=>Number.isFinite(n)&&n>=0)||rainPct>100||!kc)return NaN
  return Math.max(0,et*kc-rain*rainPct/100-reserve)
}

export function evidenceText(s:ReturnType<typeof seasonSummary>){
  const tips:string[]=[]
  if(s.ambiguous)tips.push('Verifica gli interventi condivisi o senza ciclo univoco prima del confronto.')
  if(s.liters!=null)tips.push('Per il prossimo turno verifica umidità e pioggia efficace. I litri storici non sono una riserva misurata.')
  if(s.selected.some(f=>f.nutrients))tips.push(s.N==null||s.P==null||s.K==null?
    'Completa titoli e analisi mancanti prima di stimare nuovi apporti.':
    'Confronta gli apporti con analisi del suolo e asportazioni prima di scegliere la dose.')
  if(s.treatments)tips.push('Controlla esito, avversità e vincoli dei trattamenti prima di pianificare la successione.')
  return tips
}

// Values are in kg of the same element on the same area, never kg of product.
// An estimate is allowed only with an operator-supplied analysis and coefficient.
export function availableBalance(input:{
  initial:number; supplied:number|null; fraction:number; removed:number; losses:number; demand:number
}){
  const {initial,supplied,fraction,removed,losses,demand}=input
  if(supplied==null||fraction>100||
     ![initial,supplied,fraction,removed,losses,demand].every(n=>Number.isFinite(n)&&n>=0))return null
  const balance=initial+supplied*fraction/100-removed-losses
  return {balance,gap:Math.max(0,demand-Math.max(0,balance))}
}
