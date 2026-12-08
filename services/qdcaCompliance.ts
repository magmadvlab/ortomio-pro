// Registro fitosanitario: campi derivati e controlli richiesti dall'allegato del Reg. (UE) 2023/564.
// Funzioni pure: nessun valore viene inventato. Se un dato non è calcolabile resta null.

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

type Amounts = { value: number; unit: 'kg' | 'L' }
export type TreatmentAmounts = { hectares: number | null; quantityPerHa: Amounts | null }

type DoseRow = {
  dosage?: unknown; dosage_unit?: unknown; area_treated?: unknown; mixture_liters?: unknown
}

const positive = (v: unknown) => {
  const n = typeof v === 'string' && v.trim() === '' ? NaN : Number(v)
  return Number.isFinite(n) && n > 0 ? n : null
}
const round = (n: number) => Math.round(n * 1000) / 1000

/**
 * Ettari trattati e quantità di prodotto per ettaro (kg o L).
 * area_treated è in m². Le unità "per litro" richiedono il volume di miscela.
 */
export function computeTreatmentAmounts(row: DoseRow): TreatmentAmounts {
  const area = positive(row.area_treated)
  const hectares = area === null ? null : round(area / 10000)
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
  return { hectares, quantityPerHa: per && { value: round(per.value), unit: per.unit } }
}

type QdcaRow = DoseRow & { area_identification_method?: unknown; surface_type?: unknown }

/** Campi dell'allegato non coperti da missingTreatmentFields. */
export function missingQdcaFields(row: QdcaRow): string[] {
  const out: string[] = []
  if (!(String(row.area_identification_method ?? '') in IDENTIFICATION_METHODS)) out.push('Metodo di identificazione area')
  if (!(String(row.surface_type ?? '') in SURFACE_TYPES)) out.push('Tipo di superficie')
  const { hectares, quantityPerHa } = computeTreatmentAmounts(row)
  if (hectares === null) out.push('Ettari trattati')
  if (quantityPerHa === null) out.push('Quantità per ettaro')
  return out
}

export type RegistrationStatus = 'ok' | 'due_soon' | 'late'
const DAY = 86400000
const day = (s: string) => Date.parse(s.slice(0, 10))

/**
 * Art. 3 Reg. 2023/564: registrazione senza indebito ritardo, conversione in formato
 * elettronico entro 30 giorni dall'uso. Il limite è un parametro: gli Stati possono accorciarlo.
 * registeredAt assente = non ancora registrato in formato elettronico.
 */
export function registrationStatus(input: {
  treatmentDate: string; registeredAt?: string | null; now: string; limitDays?: number; warnDays?: number
}): { days: number; status: RegistrationStatus } {
  const limit = input.limitDays ?? 30
  const warn = input.warnDays ?? 7
  const start = day(input.treatmentDate)
  if (!Number.isFinite(start)) return { days: 0, status: 'ok' }
  const end = input.registeredAt ? day(input.registeredAt) : day(input.now)
  const days = Math.max(0, Math.floor((end - start) / DAY))
  if (days > limit) return { days, status: 'late' }
  if (!input.registeredAt && days >= limit - warn) return { days, status: 'due_soon' }
  return { days, status: 'ok' }
}
