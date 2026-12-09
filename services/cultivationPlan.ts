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
