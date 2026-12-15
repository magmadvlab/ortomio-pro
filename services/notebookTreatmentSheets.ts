import type {NutritionTreatment} from '@/types/nutrition'
import type {NotebookEntry,NotebookRow} from './campaignNotebookService'
import {bbchCode} from './notebookBbch'
import {partialAreaText} from './notebookPartialAreas'
import {detailOf,totalApplied} from './notebookChecks'
import {treatmentWaterModes,type TreatmentWaterMode} from './treatmentWater'

type Sheet = {title:string; rows:[label:string,value:string,preference?:'water'|'partialAreas'][]}
export type TreatmentSheets = {id:string; source:string; sections:Sheet[]}

const units:Record<string,string>={g_per_sqm:'g/m²',ml_per_liter:'ml/L',g_per_liter:'g/L',kg_per_ha:'kg/ha',l_per_ha:'L/ha'}
const number=new Intl.NumberFormat('it-IT',{maximumSignificantDigits:15,useGrouping:false})
const missing='Non registrato'
const text=(value:unknown)=>typeof value==='string' && value.trim()?value:missing
const quantity=(value:unknown,unit:string)=>typeof value==='number' && Number.isFinite(value)?number.format(value)+' '+unit:missing

function sheets(id:string,source:string,row:NotebookRow,where:string):TreatmentSheets {
  const total=totalApplied(row)
  const doseUnit=typeof row.dosage_unit==='string' ? units[row.dosage_unit]??row.dosage_unit : ''
  const dose=doseUnit?quantity(row.dosage,doseUnit):missing
  const waterMode=typeof row.water_application_mode==='string' && Object.hasOwn(treatmentWaterModes,row.water_application_mode)
    ? treatmentWaterModes[row.water_application_mode as TreatmentWaterMode] : missing
  const product:[string,string]=['Prodotto',text(row.product_name)]
  const prescription:Sheet={title:'Scheda di prescrizione',rows:[
    product,['Dose',dose],['Coltura o codice EPPO',text(row.crop_name||row.eppo_code)],['Unità produttive o riferimento',text(where)],
    ['Avversità',text(row.target_pest)],['Metodo di applicazione',text(row.method)],
  ]}
  if(row.registration_number)prescription.rows.push(['Numero autorizzazione',text(row.registration_number)])
  if(bbchCode(row.bbch_stage))prescription.rows.push(['BBCH',bbchCode(row.bbch_stage)])
  if(row.operator_name)prescription.rows.push(['Operatore',text(row.operator_name)])
  const preparation:Sheet={title:'Scheda di preparazione',rows:[
    product,['Dose',dose],['Lotto prodotto',text(row.product_lot_code)],
    ['Quantità di prodotto calcolata',total?quantity(total.value,total.unit):'Non determinabile'],
    ['Modalità acqua',waterMode,'water'],['Acqua per ettaro',quantity(row.water_volume_hl_per_ha,'hL/ha'),'water'],
    ['Acqua totale',quantity(row.total_water_hl,'hL'),'water'],['Miscela totale',quantity(row.mixture_liters,'L'),'water'],
  ]}
  if (row.area_treated!=null && (!row.use_type||row.use_type==='superfici'))preparation.rows.push(['Superficie trattata',quantity(row.area_treated,'m²')])
  const partial=partialAreaText(detailOf(row))
  if(partial)preparation.rows.push(['Dettaglio superfici',partial,'partialAreas'])
  if(row.mixing_instructions)preparation.rows.push(['Istruzioni registrate',text(row.mixing_instructions)])
  return {id,source,sections:[prescription,preparation]}
}

export function recordedTreatmentSheets(entry:NotebookEntry) {
  const row=entry.details
  const revision=typeof row.revision_no==='number'?' · Revisione '+row.revision_no:''
  return sheets(entry.sourceId,'Registro trattamenti · '+entry.date+revision+(row.voided_at?' · Annullato':''),row,entry.parcel)
}

export function plannedTreatmentSheets(plan:NutritionTreatment) {
  return sheets(plan.id,'Piano del trattamento · Data prevista '+plan.scheduledDate,{
    registration_number:plan.catalogRegistrationNumber,product_name:plan.productName,eppo_code:plan.eppoCode,bbch_stage:plan.bbchStage,operator_name:plan.operatorName,dosage:plan.dosage,dosage_unit:plan.dosageUnit,target_pest:plan.targetPest,
    method:plan.applicationMethod,water_application_mode:plan.waterApplicationMode,water_volume_hl_per_ha:plan.waterVolumeHlPerHa,
    total_water_hl:plan.totalWaterHl,mixture_liters:plan.mixtureLiters,area_treated:plan.actualCoverage,
    use_type:plan.useType,structure_volume_m3:plan.structureVolumeM3,structure_surface_m2:plan.structureSurfaceM2,
    mixing_instructions:plan.mixingInstructions,
  },plan.productionUnitIds?.join(', ') || plan.fieldRowId || plan.zoneId || '')
}
