import { detailOf, totalApplied } from './notebookChecks'
import type { NotebookRow } from './campaignNotebookService'
import type { SlurryDryAnalysis } from './notebookFertilizationService'
import { measuredAreas } from './notebookAreaReport'

const elements = ['N','P','K'] as const
const fields = {N:'nitrogen',P:'phosphorus',K:'potassium'} as const
const columns = {N:'appliedNitrogenKg',P:'appliedPhosphorusKg',K:'appliedPotassiumKg'} as const
const elementalP = (2 * 30.974) / (2 * 30.974 + 5 * 15.999)

export function nutrientMasses(products:(NotebookRow|undefined)[], area:NotebookRow['area_applied'], analyses:(SlurryDryAnalysis|undefined)[] = []) {
  function kilograms(element:typeof elements[number]) {
    let sum = 0
    for (const [index,product] of products.entries()) {
      if (!product) return null
      const mass = totalApplied({...product,area_applied:area})
      const analysis=analyses[index]
      if (analysis) {
        const grade=analysis[fields[element]]
        const wetKg=mass?.unit==='kg' ? mass.value :
          mass?.unit==='L' && analysis.densityKgL ? mass.value*analysis.densityKgL : null
        if (wetKg===null || analysis.dryPercent==null || grade==null) return null
        sum += wetKg * (analysis.dryPercent/100) * (grade/100)
        continue
      }
      const evidence = products.length===1 ? detailOf({book_detail:product.book_detail}) : {}
      const detail = detailOf({...product,book_detail:null})
      const name = fields[element]
      const grade = evidence[name] ?? detail[name]
      const percent = Number(grade)
      if (!grade?.trim() || !Number.isFinite(percent) || percent<0 || percent>100) return null
      const basis = evidence.phosphorus !== undefined ? evidence.basis : 'P'
      const kg = mass?.unit==='kg' ? mass.value :
        evidence.totalUnit==='kg' ? Number(evidence.declaredTotal) : null
      if (kg===null || !Number.isFinite(kg) || kg<=0) return null
      if (element==='P' && !['P','P2O5'].includes(basis)) return null
      sum += kg * percent / 100 * (element==='P' && basis==='P2O5' ? elementalP : 1)
    }
    return products.length ? sum : null
  }
  return {appliedNitrogenKg:kilograms('N'),appliedPhosphorusKg:kilograms('P'),appliedPotassiumKg:kilograms('K')}
}

type ReportRow = Parameters<typeof measuredAreas>[0][number] & {
  slurryNote?:unknown; date?:unknown; parcel?:unknown; outsideSelection?:boolean
  appliedNitrogenKg?:unknown; appliedPhosphorusKg?:unknown; appliedPotassiumKg?:unknown
}
const format = (n:number)=>n.toLocaleString('it-IT',{maximumFractionDigits:4})

export function notebookNutrientReport(rows:ReportRow[]) {
  const unique = new Map<string,ReportRow>()
  for (const row of rows) {
    if (row.kind==='Concimazione' && !row.voidedAt && row.sourceId && row.sourceTable)
      unique.set(JSON.stringify([row.sourceTable,row.sourceId]),row)
  }
  const applications = [...unique.values()]
  if (!applications.length) return null
  function rates(group:ReportRow[],area:number|null) {
    return elements.map(element=>{
      let kg=0
      for(const row of group) {
        const mass=row[columns[element]]
        if(row.outsideSelection || typeof mass!=='number' || !Number.isFinite(mass)) return element+' n.d.'
        kg+=mass
      }
      return element+' '+(area ? format(kg*10000/area)+' kg/ha' : 'n.d.')
    }).join(' · ')
  }
  const areaOf=(row:ReportRow)=>!row.outsideSelection && typeof row.areaSqm==='number' && row.areaSqm>0 ? row.areaSqm : null
  const lines=applications.map(row=>{
    const area=areaOf(row)
    return [String(row.date??''),String(row.parcel??''),'Concimazione',rates([row],area)+(area?' · '+format(area)+' m²':'')+(row.slurryNote?' · '+row.slurryNote:'')]
  })
  const measured=measuredAreas(applications)
  const union=applications.length===1 ? areaOf(applications[0]) :
    applications.every(row=>areaOf(row)!==null) ? measured?.unique??null : null
  lines.push(['','','Totale del periodo',rates(applications,union)+(union?' · '+format(union)+' m² di terreno concimato':' · Superficie unica non determinabile')])
  lines.push(['','','Unità di calcolo','N, P e K elementari. n.d. indica dati insufficienti per il calcolo.'])
  return {title:'Apporti NPK per ettaro',rows:lines}
}
