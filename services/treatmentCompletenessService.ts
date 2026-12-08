type Observation = { observedAt: string; bbchCode?: string; fieldRowId?: string; plantId?: string }
export function latestBbch(observations: Observation[], date: string, row?: string, plants: string[] = []) {
  const end = Date.parse(date.slice(0, 10))
  const candidates = observations.filter(o => {
    const age = end - Date.parse(o.observedAt.slice(0, 10))
    return age >= 0 && age <= 14 * 86400000 && /^\d{1,2}$/.test(o.bbchCode ?? '') &&
      (o.plantId ? plants.includes(o.plantId) : !!row && o.fieldRowId === row)
  }).sort((a,b) => b.observedAt.localeCompare(a.observedAt))
  return candidates.length ? Number(candidates[0].bbchCode) : undefined
}

const checks = {
  eppo_code: 'Coltura EPPO', registration_number: 'N. autorizzazione', dosage: 'Dose', dosage_unit: 'Unità',
  operator_name: 'Operatore', treatment_date: 'Data', application_time: 'Ora', area_treated: 'Superficie', target_pest: 'Avversità',
}
export function missingTreatmentFields(row: Partial<Record<keyof typeof checks | 'use_type', unknown>>) {
  return (Object.keys(checks) as (keyof typeof checks)[]).filter(key => {
    if (key === 'application_time' && (row.use_type === 'sementi' || row.use_type === 'ambiente_chiuso')) return false
    if (key === 'area_treated' && (row.use_type === 'sementi' || row.use_type === 'ambiente_chiuso')) return false
    const value = row[key]
    if (key === 'dosage' || key === 'area_treated') return !Number.isFinite(Number(value)) || Number(value) <= 0
    return !String(value ?? '').trim()
  }).map(key => checks[key])
}
