type AreaRow = {
  sourceTable?: unknown; sourceId?: unknown; kind?: unknown; areaSqm?: unknown
  parcelId?: unknown; wholeParcel?: unknown; voidedAt?: unknown
}

const hectares = (sqm:number) => (sqm/10000).toLocaleString('it-IT',{maximumFractionDigits:8})+' ha'

export function measuredAreas(rows: AreaRow[]) {
  const seen = new Set<string>()
  const plots = new Map<string,{area:number; full:number[]; passes:number}>()
  let worked = 0, unlocated = false, measured = 0
  for (const row of rows) {
    if (row.voidedAt || !row.sourceTable || !row.sourceId || typeof row.areaSqm !== 'number' ||
      !Number.isFinite(row.areaSqm) || row.areaSqm <= 0) continue
    const key = JSON.stringify([row.sourceTable,row.sourceId,row.kind])
    if (seen.has(key)) continue
    seen.add(key)
    worked += row.areaSqm
    measured++
    if (typeof row.parcelId !== 'string' || !row.parcelId) { unlocated=true; continue }
    const plot=plots.get(row.parcelId) ?? {area:0,full:[],passes:0}
    plot.passes++
    plot.area=Math.max(plot.area,row.areaSqm)
    if (row.wholeParcel===true) plot.full.push(row.areaSqm)
    plots.set(row.parcelId,plot)
  }
  if (!measured) return null
  let unique=0
  for(const plot of plots.values()){
    if(plot.passes>1 && (!plot.full.length || !plot.full.every(area=>area===plot.area))) unlocated=true
    unique+=plot.area
  }
  return {unique:unlocated?null:unique,worked,measured}
}

export function notebookAreaReport(rows:AreaRow[]) {
  const areas=measuredAreas(rows)
  if (!areas) return null
  const {unique,worked,measured}=areas
  return {title:'Superfici degli interventi',rows:[
    ['','','Superficie lavorata',hectares(worked)+' · '+measured+' interventi con superficie registrata'],
    ['','','Terreno interessato dagli interventi misurati',unique===null?'Non determinabile: ripartizione o sovrapposizione sconosciuta.':hectares(unique)],
  ]}
}
