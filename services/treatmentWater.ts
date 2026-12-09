export const treatmentWaterModes = {
  normal: 'Volume normale',
  low_ultralow: 'Basso/Ultrabasso volume',
  none: 'Acqua non necessaria',
  fertigation: 'Fertirrigazione',
} as const

export type TreatmentWaterMode = keyof typeof treatmentWaterModes

export function validateTreatmentWater(rate?: number | null, total?: number | null, mode?: TreatmentWaterMode | null) {
  if (mode != null && !Object.prototype.hasOwnProperty.call(treatmentWaterModes, mode)) {
    throw new Error('Modalità di impiego dell’acqua non valida.')
  }
  if ([rate, total].some(value => value != null && (!Number.isFinite(value) || value < 0))) {
    throw new Error('Il volume e il totale dell’acqua devono essere numeri finiti non negativi.')
  }
}

export function sameWaterValue(left?: number | string | null, right?: number | string | null) {
  return (left ?? null) === (right ?? null)
}

export function checkTreatmentWaterSchema(error: { code?: string; message?: string }) {
  if (['42703', 'PGRST204'].includes(error.code ?? '') && /water_application_mode|water_volume_hl_per_ha|total_water_hl/.test(error.message ?? '')) {
    throw new Error('Questo schema non supporta ancora i dati sull’acqua del trattamento. Operazione non salvata.')
  }
}
