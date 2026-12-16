import { calendarDate } from './qdcaCompliance'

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
export type TreatmentRequiredField = keyof typeof checks
type TreatmentCompletenessRow = Partial<Record<TreatmentRequiredField | 'use_type',unknown>> & {
  application_context?:unknown
}

export function missingTreatmentKeys(row: TreatmentCompletenessRow, strict = false) {
  return (Object.keys(checks) as (keyof typeof checks)[]).filter(key => {
    const context=row.application_context as import('../types/nutrition').NutritionTreatment['applicationContext']
    if (key==='eppo_code' && row.use_type==='ambiente_chiuso' && context?.situation?.trim())return false
    if (key === 'application_time' && !row.application_time){
      if(context?.reason?.trim() && context.time)return false // a required omission remains flagged in the register
      if(row.use_type==='sementi'||row.use_type==='ambiente_chiuso')return false
    }
    if (key === 'area_treated' && (row.use_type === 'sementi' || row.use_type === 'ambiente_chiuso')) return false
    const value = row[key]
    if (key === 'dosage' || key === 'area_treated') return !Number.isFinite(Number(value)) || Number(value) <= 0
    if(strict&&key==='treatment_date')return typeof value!=='string'||!value||calendarDate(value)!==value
    if(strict&&key==='application_time')return !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?$/.test(String(value??'').trim())
    return !String(value ?? '').trim()
  })
}

export function missingTreatmentFields(row:TreatmentCompletenessRow, strict=false) {
  return missingTreatmentKeys(row,strict).map(key=>checks[key])
}

export function plannerTreatmentFields(treatment:Partial<import('../types/nutrition').NutritionTreatment>,registrationNumber?:string) {
  return {
    application_context:treatment.applicationContext,
    use_type:treatment.useType, eppo_code:treatment.eppoCode, registration_number:registrationNumber,
    dosage:treatment.dosage, dosage_unit:treatment.dosageUnit, area_treated:treatment.actualCoverage,
    operator_name:treatment.operatorName, treatment_date:treatment.actualApplicationDate,
    application_time:treatment.applicationTime, target_pest:treatment.targetPest,
  }
}
