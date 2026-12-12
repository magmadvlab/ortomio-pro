// A missing parcel area makes the total unknown, even when other parcels have an area.
export function selectedAreaSqm(units: {id:string; hectares?:number|null}[]) {
  const unique = new Map(units.map(unit => [unit.id, unit.hectares]))
  if (!unique.size) return undefined
  let hectares = 0
  for (const area of unique.values()) {
    if (typeof area !== 'number' || !Number.isFinite(area) || area <= 0) return undefined
    hectares += area
  }
  return Number((hectares * 10000).toPrecision(15))
}
