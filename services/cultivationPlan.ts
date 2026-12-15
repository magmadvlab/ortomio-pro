import type { ProductionCycle } from './productionCycleRegister'
import type { FarmParcel } from '@/types/farmRegistry'
import type { FieldRow, GardenZone, PlantingBatch } from '@/types/fieldRow'
import type { NotebookData, NotebookRow } from './campaignNotebookService'
import type { NotebookLocation } from './workspaceNavigation'

export const planSections = {
  unita: 'Unità produttive',
  successioni: 'Successioni colturali',
  catasto: 'Catasto',
  fertilizzazione: 'Piani di fertilizzazione',
  irrigazione: 'Piani di irrigazione',
  piogge: 'Piogge',
  fotografie: 'Fotografie',
} as const
export type PlanSection = keyof typeof planSections
export type PlanContext = { location: NotebookLocation; data: NotebookData }
export function planSection(value: string): PlanSection | undefined {
  return Object.hasOwn(planSections, value) ? (value as PlanSection) : undefined
}

export function productionUnit(data: NotebookData, row?: string | null, zone?: string | null) {
  const parcels = data.farm_parcels ?? []
  const rowZone = row && data.field_rows?.find((r) => r.id === row)?.zone_id
  return (
    parcels.find((p) => row && p.field_row_id === row) ??
    parcels.find((p) => (rowZone || zone) && p.zone_id === (rowZone || zone))
  )
}

export function inUnit(ctx: PlanContext, row?: string | null, zone?: string | null) {
  return !ctx.location.parcel || productionUnit(ctx.data, row, zone)?.id === ctx.location.parcel
}

export function selectedUnit(ctx: PlanContext): NotebookRow | undefined {
  return ctx.data.farm_parcels?.find((p) => p.id === ctx.location.parcel)
}

export async function planPages<T>(read: (offset: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await read(rows.length)
    if (error) throw error
    if (!data) throw new Error('Dati del Piano non disponibili.')
    rows.push(...data)
    if (data.length < 100) return rows
  }
}

type RainForecast = {
  forecastDate: string
  generatedFromDate: string
  precipitationMm: number
  source: 'open_meteo_forecast' | 'synthetic_fallback'
}
export function latestRainForecasts(rows: { log_date: string; snapshots: unknown }[], year: number) {
  const forecasts = new Map<string, RainForecast>()
  for (const row of rows) {
    if (!Array.isArray(row.snapshots)) continue
    for (const item of row.snapshots) {
      if (
        typeof item?.forecastDate !== 'string' ||
        !item.forecastDate.startsWith(year + '-') ||
        typeof item.precipitationMm !== 'number' ||
        !Number.isFinite(item.precipitationMm) ||
        !['open_meteo_forecast', 'synthetic_fallback'].includes(item.source)
      )
        continue
      const previous = forecasts.get(item.forecastDate)
      if (!previous || row.log_date > previous.generatedFromDate)
        forecasts.set(item.forecastDate, {
          forecastDate: item.forecastDate,
          generatedFromDate: row.log_date,
          precipitationMm: item.precipitationMm,
          source: item.source,
        })
    }
  }
  return [...forecasts.values()].sort((a, b) => b.forecastDate.localeCompare(a.forecastDate))
}

export interface PhytoUnitOption {
  id: string
  name: string
  municipality: string
  code: string
  crops: string[]
  varieties: string[]
  cropVarieties?: {crop:string; variety:string}[]
  hectares: number
}

export function matchesUnitCrop(unit: PhytoUnitOption, crop: string, variety: string) {
  if (crop && variety) return !!unit.cropVarieties?.some(pair=>pair.crop===crop && pair.variety===variety)
  return (!crop || unit.crops.includes(crop)) && (!variety || unit.varieties.includes(variety))
}

export function phytoUnitOptions(
  parcels: Pick<FarmParcel, 'id' | 'name' | 'pcg_reference' | 'cadastral_municipality' | 'area_ha' | 'field_row_id' | 'zone_id'>[],
  rows: Pick<FieldRow, 'id' | 'zoneId' | 'cultivar'>[],
  zones: Pick<GardenZone, 'id' | 'primaryCultivar'>[],
  batches: Pick<PlantingBatch, 'fieldRowId' | 'plantName' | 'variety'>[],
  cycles: Pick<ProductionCycle, 'parcel' | 'fields'>[] = [],
): PhytoUnitOption[] {
  const options = parcels.map(parcel => ({
    id: parcel.id, name: parcel.name, code: parcel.pcg_reference, hectares: parcel.area_ha,
    municipality: parcel.cadastral_municipality || '',
    crops: new Set<string>(), varieties: new Set<string>(), cropVarieties: [] as {crop:string;variety:string}[],
  }))
  // The execution date is entered later. Include every cycle for these parcels
  // as a search option and leave date validation to verifyCycleCoverage.
  const byParcel = new Map(options.map(unit => [unit.id, unit]))
  for (const { parcel, fields } of cycles) {
    const unit = byParcel.get(parcel)
    if (fields.crop?.trim()) unit?.crops.add(fields.crop.trim())
    if (fields.variety?.trim()) {
      unit?.varieties.add(fields.variety.trim())
      if(fields.crop?.trim()) unit?.cropVarieties.push({crop:fields.crop.trim(),variety:fields.variety.trim()})
    }
  }
  const byRow = new Map<string, typeof options[number]>()
  const byZone = new Map<string, typeof options[number]>()
  for (const [i, parcel] of parcels.entries()) {
    if (parcel.field_row_id) byRow.set(parcel.field_row_id, options[i])
    if (parcel.zone_id) byZone.set(parcel.zone_id, options[i])
  }
  for (const zone of zones) {
    if (zone.primaryCultivar) byZone.get(zone.id)?.crops.add(zone.primaryCultivar)
  }
  for (const row of rows) {
    const unit = byRow.get(row.id) ?? byZone.get(row.zoneId || '')
    if (unit) {
      byRow.set(row.id, unit)
      if (row.cultivar) unit.crops.add(row.cultivar)
    }
  }
  for (const batch of batches) {
    const unit = byRow.get(batch.fieldRowId)
    if (batch.plantName) unit?.crops.add(batch.plantName)
    if (batch.variety) {
      unit?.varieties.add(batch.variety)
      if(batch.plantName) unit?.cropVarieties.push({crop:batch.plantName,variety:batch.variety})
    }
  }
  return options.map(unit => ({ ...unit, crops: [...unit.crops].sort(), varieties: [...unit.varieties].sort() }))
}
