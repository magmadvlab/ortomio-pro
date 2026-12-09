// Registro fitosanitario: campi derivati e controlli richiesti dall'allegato del Reg. (UE) 2023/564.
// Funzioni pure: nessun valore viene inventato. Se un dato non è calcolabile resta null.

import registrationRule from '../rules/deadline.json'

export const IDENTIFICATION_METHODS = {
  catastale: 'Riferimenti catastali',
  geospaziale_pac: 'Unità della domanda geospaziale PAC',
  gps: 'Posizione GPS',
  altro: 'Altro metodo documentato',
} as const

export const SURFACE_TYPES = {
  agricola: 'Terreno agricolo',
  ricreativa: 'Area ricreativa',
  ferroviaria: 'Binari ferroviari',
  non_coltivata: 'Superficie non coltivata',
  serra: 'Serra',
} as const

export type IdentificationMethod = keyof typeof IDENTIFICATION_METHODS
export type SurfaceType = keyof typeof SURFACE_TYPES

export type Amounts = { value: number; unit: 'kg' | 'L' }
export type TreatmentAmounts = { hectares: number | null; quantityPerHa: Amounts | null }

type DoseRow = {
  dosage?: unknown; dosage_unit?: unknown; area_treated?: unknown; mixture_liters?: unknown
}

const positive = (v: unknown) => {
  const n = typeof v === 'string' && v.trim() === '' ? NaN : Number(v)
  return Number.isFinite(n) && n > 0 ? n : null
}

/**
 * Ettari trattati e quantità di prodotto per ettaro (kg o L).
 * area_treated è in m². Le unità "per litro" richiedono il volume di miscela.
 */
export function computeTreatmentAmounts(row: DoseRow): TreatmentAmounts {
  const area = positive(row.area_treated)
  const hectares = area === null ? null : area / 10000
  const dose = positive(row.dosage)
  if (area === null || dose === null) return { hectares, quantityPerHa: null }
  const ha = area / 10000
  const mixture = positive(row.mixture_liters)
  let per: Amounts | null = null
  switch (row.dosage_unit) {
    case 'kg_per_ha': per = { value: dose, unit: 'kg' }; break
    case 'l_per_ha': per = { value: dose, unit: 'L' }; break
    case 'g_per_sqm': per = { value: dose * 10, unit: 'kg' }; break // 1 g/m² = 10 kg/ha
    case 'g': per = { value: dose / 1000 / ha, unit: 'kg' }; break
    case 'kg': per = { value: dose / ha, unit: 'kg' }; break
    case 'ml': per = { value: dose / 1000 / ha, unit: 'L' }; break
    case 'L': per = { value: dose / ha, unit: 'L' }; break
    case 'g_per_liter': if (mixture) per = { value: (dose * mixture) / 1000 / ha, unit: 'kg' }; break
    case 'ml_per_liter': if (mixture) per = { value: (dose * mixture) / 1000 / ha, unit: 'L' }; break
  }
  return { hectares, quantityPerHa: per && { value: round6(per.value), unit: per.unit } }
}

export const USE_TYPES = {
  superfici: 'Trattamento di superfici',
  ambiente_chiuso: 'Ambiente chiuso (deposito, serra permanente)',
  sementi: 'Sementi o materiale di moltiplicazione',
} as const
export const SEED_UNITS = { kg: 'kg di sementi', t: 'tonnellate di sementi', n: 'numero di sementi' } as const
export type UseType = keyof typeof USE_TYPES
export type SeedUnit = keyof typeof SEED_UNITS

type StructureRow = DoseRow & { structure_volume_m3?: unknown; structure_surface_m2?: unknown }
type SeedRow = DoseRow & { seed_quantity?: unknown; seed_quantity_unit?: unknown }
// 6 cifre significative: mai arrotondare a 0 una quantità piccola ma reale (es. grammi su milioni di semi)
const round6 = (n: number) => Number(n.toPrecision(6))

/** Prodotto totale in kg o L, solo per le unità che esprimono un totale (o un totale ricavabile dal volume di miscela). */
function totalProduct(row: DoseRow): Amounts | null {
  const dose = positive(row.dosage)
  if (dose === null) return null
  const mixture = positive(row.mixture_liters)
  switch (row.dosage_unit) {
    case 'g': return { value: dose / 1000, unit: 'kg' }
    case 'kg': return { value: dose, unit: 'kg' }
    case 'ml': return { value: dose / 1000, unit: 'L' }
    case 'L': return { value: dose, unit: 'L' }
    case 'g_per_liter': return mixture ? { value: (dose * mixture) / 1000, unit: 'kg' } : null
    case 'ml_per_liter': return mixture ? { value: (dose * mixture) / 1000, unit: 'L' } : null
  }
  return null
}

export type StructureAmounts = { basis: 'm3' | 'm2' | null; quantity: Amounts | null }

/** Ambienti chiusi: quantità per m³ (se c'è il volume) oppure per m² (superficie). Mai inventata. */
export function computeStructureAmounts(row: StructureRow): StructureAmounts {
  const volume = positive(row.structure_volume_m3)
  const surface = positive(row.structure_surface_m2)
  const basis = volume ? 'm3' : surface ? 'm2' : null
  if (!basis) return { basis: null, quantity: null }
  const total = totalProduct(row)
  let quantity: Amounts | null = null
  if (total) quantity = { value: total.value / (volume ?? surface!), unit: total.unit }
  else if (basis === 'm2') {
    const dose = positive(row.dosage)
    if (dose !== null) {
      if (row.dosage_unit === 'kg_per_ha') quantity = { value: dose / 10000, unit: 'kg' }
      else if (row.dosage_unit === 'l_per_ha') quantity = { value: dose / 10000, unit: 'L' }
      else if (row.dosage_unit === 'g_per_sqm') quantity = { value: dose / 1000, unit: 'kg' }
    }
  }
  return { basis, quantity: quantity && { value: round6(quantity.value), unit: quantity.unit } }
}

export type SeedAmounts = { per: SeedUnit | null; quantity: Amounts | null }

/** Sementi: prodotto applicato per kg, tonnellata o numero di sementi (nell'unità scelta). */
export function computeSeedAmounts(row: SeedRow): SeedAmounts {
  const per = Object.hasOwn(SEED_UNITS, String(row.seed_quantity_unit ?? '')) ? (row.seed_quantity_unit as SeedUnit) : null
  const treated = positive(row.seed_quantity)
  if (!per || treated === null) return { per, quantity: null }
  const total = totalProduct(row)
  return { per, quantity: total && { value: round6(total.value / treated), unit: total.unit } }
}

type QdcaRow = StructureRow & SeedRow & {
  use_type?: unknown; structure_ref?: unknown; area_identification_method?: unknown; surface_type?: unknown
}

/** Campi dell'allegato non coperti da missingTreatmentFields, secondo il tipo di utilizzo. */
export function missingQdcaFields(row: QdcaRow): string[] {
  const out: string[] = []
  const rawType = row.use_type == null || row.use_type === '' ? 'superfici' : String(row.use_type)
  if (!(Object.hasOwn(USE_TYPES, rawType))) return ['Tipo di utilizzo']
  const method = Object.hasOwn(IDENTIFICATION_METHODS, String(row.area_identification_method ?? ''))
  if (!method) out.push('Metodo di identificazione area')
  if (rawType === 'ambiente_chiuso') {
    if (!String(row.structure_ref ?? '').trim()) out.push('Numero deposito/serra')
    const { basis, quantity } = computeStructureAmounts(row)
    if (!basis) out.push('Volume o superficie della struttura')
    if (!quantity) out.push(basis === 'm2' ? 'Quantità per m²' : 'Quantità per m³')
  } else if (rawType === 'sementi') {
    const { per, quantity } = computeSeedAmounts(row)
    if (!per || positive(row.seed_quantity) === null) out.push('Quantità di sementi trattata')
    else if (!quantity) out.push('Quantità per unità di sementi')
  } else {
    if (!(Object.hasOwn(SURFACE_TYPES, String(row.surface_type ?? '')))) out.push('Tipo di superficie')
    const { hectares, quantityPerHa } = computeTreatmentAmounts(row)
    if (hectares === null) out.push('Ettari trattati')
    if (quantityPerHa === null) out.push('Quantità per ettaro')
  }
  return out
}

export type RegistrationStatus = 'ok' | 'due_soon' | 'late' | 'unknown'
const DAY = 86400000
const italy = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' })
export function calendarDate(s: string) {
  const d = new Date(s)
  if (!Number.isFinite(d.getTime())) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return d.toISOString().startsWith(s) ? s : ''
  return italy.format(d)
}
export function requireTreatmentExecutionDate(value?: string | null, today = calendarDate(new Date().toISOString())) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || calendarDate(value) !== value) {
    throw new Error('Scegli una data effettiva valida per il trattamento.')
  }
  if (value > today) throw new Error('La data effettiva del trattamento non può essere futura.')
  return value
}

const day = (s: string) => Date.parse(calendarDate(s))

export function registrationDeadline(date:string) {
  const start = day(date)
  if (!Number.isFinite(start)) return null
  return new Date(start + registrationRule.limitDays * DAY).toISOString().slice(0,10)
}

/**
 * Soglie operative del Quaderno, in attesa di conferma della disciplina nazionale.
 * registeredAt assente = non ancora registrato in formato elettronico.
 */
export function registrationStatus(input: {
  treatmentDate: string; registeredAt?: string | null; now: string; limitDays?: number; warnDays?: number
}): { days: number; status: RegistrationStatus } {
  const limit = input.limitDays ?? registrationRule.limitDays
  const warn = input.warnDays ?? registrationRule.warnDays
  const start = day(input.treatmentDate)
  const end = input.registeredAt ? day(input.registeredAt) : day(input.now)
  if (!Number.isFinite(end - start)) return { days: 0, status: 'unknown' }
  const days = Math.max(0, Math.floor((end - start) / DAY))
  if (days > limit) return { days, status: 'late' }
  if (!input.registeredAt && days >= limit - warn) return { days, status: 'due_soon' }
  return { days, status: 'ok' }
}

/** Periodo per una richiesta dell'autorità (art. 4): ultimi 12 mesi fino a oggi, estremi inclusi. */
export function authorityExportPeriod(now: string): { from: string; to: string } {
  const to = calendarDate(now)
  const [y, m, d] = to.split('-').map(Number)
  const from = new Date(Date.UTC(y - 1, m - 1, d))
  if (from.getUTCMonth() !== m - 1) from.setUTCDate(0) // 29 febbraio: ultimo giorno del mese
  return { from: from.toISOString().slice(0, 10), to }
}

export function authorityExportParams(gardenId: string, now: string): URLSearchParams {
  const { from, to } = authorityExportPeriod(now)
  return new URLSearchParams({ garden_id: gardenId, dataset: 'phyto_register_eu', from, to, includeVoided: 'true' })
}

export function recordedDelay(date: string, createdAt: unknown) {
  if (typeof createdAt !== 'string' || !createdAt) return null
  const result = registrationStatus({ treatmentDate: date, registeredAt: createdAt, now: createdAt })
  return result.status === 'unknown' ? null : result
}
