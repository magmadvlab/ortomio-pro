import { evidenceIndex, indexSchema } from './notebookEvidenceIndex'
import {categoryLabel} from './notebookTreatmentSearch'
import {partialAreaText} from './notebookPartialAreas'
import {bbchCode} from './notebookBbch'
import 'server-only'
import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { jsPDF } from 'jspdf'
import { buildEntries, kinds, loadNotebookData, notebookSnapshot } from './campaignNotebookService'
import type { ExportEnvelope } from './regulatoryExportService.server'
import { computeSeedAmounts, computeStructureAmounts, computeTreatmentAmounts, recordedDelay, registrationDeadline, USE_TYPES } from './qdcaCompliance'

import { exportUnitLabel, loadOperationRecords, operationEntries } from './notebookOperationEntries'
export { exportUnitLabel } from './notebookOperationEntries'
import { notebookNutrientReport, nutrientMasses } from './notebookNutrients'
import { fertilizerMovements, slurryNitrogen } from './notebookNitrateControl'
import { notebookAreaReport } from './notebookAreaReport'
import { registerSections } from './notebookRegisterReport'
import { treatmentWaterModes } from './treatmentWater'
import { contextOf, detailOf, totalApplied } from './notebookChecks'
export const notebookV2='ortomio-notebook-v2'
export const notebookVersion = 'ortomio-notebook-v1'
const nullableText = z.string().nullable()
const amount = z.number().finite().nullable()
const rowSchema = z.strictObject({
  date:z.iso.date(), kind:z.enum([...kinds,'Operazione']), title:z.string(), sourceTable:z.string(), sourceId:z.string(),
  parcelId:z.string(), parcel:z.string(), crop:z.string(), cuaa:nullableText, farm:nullableText,
  fieldRowId:nullableText, bedRowId:nullableText, zoneId:nullableText,
  time:nullableText, eppo:nullableText, bbch:amount, product:nullableText, registrationNumber:nullableText,
  activeIngredient:nullableText, lot:nullableText, targetPest:nullableText, dose:amount, doseUnit:nullableText,
  waterApplicationMode:z.enum(Object.keys(treatmentWaterModes) as (keyof typeof treatmentWaterModes)[]).nullable().optional(),
  appliedNitrogenKg:amount.optional(),appliedPhosphorusKg:amount.optional(),appliedPotassiumKg:amount.optional(),
  nitrateReview:z.string().optional(),slurryNote:nullableText.optional(),fertilizerProducts:nullableText.optional(), declaredWaterVolume:nullableText.optional(), declaredTotalWater:nullableText.optional(),
  waterVolumeHlPerHa:amount.optional(), totalWaterHl:amount.optional(),
  partialAreaDetails:z.string().optional(), wholeParcel:z.boolean().optional(), areaSqm:amount, mixtureLiters:amount, method:nullableText, intervalDays:amount, operator:nullableText,
  license:nullableText, licenseExpiry:nullableText, equipment:nullableText, serial:nullableText,
  operationDetails:z.string().optional(),operationWaterDetails:z.string().optional(),
  quantity:amount, unit:nullableText, durationMinutes:amount, variety:nullableText, plants:amount,
  reason:nullableText, notes:nullableText, warnings:z.string(), revision:amount,
  voidedAt:nullableText, voidReason:nullableText,
  areaIdentificationMethod:nullableText, surfaceType:nullableText, hectares:amount,
  quantityPerHa:amount, quantityPerHaUnit:nullableText, registeredAt:nullableText,
  registrationDelayDays:amount, registrationStatus:nullableText, registrationDeadline:z.iso.date().nullable(),
  useType:nullableText, structureRef:nullableText, structureVolumeM3:amount, structureSurfaceM2:amount,
  quantityPerUnit:amount, quantityPerUnitUnit:nullableText, seedQuantity:amount, seedQuantityUnit:nullableText, seedLotCode:nullableText,
})
export const notebookSchema = z.strictObject({
  schemaVersion:z.literal(notebookVersion), generatedAt:z.iso.datetime(), timezone:z.literal('Europe/Rome'),
  gardenId:z.string().min(1), gardenName:z.string(), dataset:z.enum(['campaign_notebook','phyto_register_eu']),
  period:z.strictObject({from:z.iso.date().nullable(), to:z.iso.date().nullable()}),
  registers:registerSections.optional(),sourceTables:z.array(z.string()), rows:z.array(rowSchema),
})
const extraSchema = {
  holder:nullableText.optional(),buyer:nullableText.optional(),copyStatus:nullableText.optional(),
  copyDate:nullableText.optional(),copyVersion:nullableText.optional(),copyReceipt:nullableText.optional(),
  situation:nullableText.optional(),timeApplicability:nullableText.optional(),stageApplicability:nullableText.optional(),contextReason:nullableText.optional(),
  workCode:nullableText.optional(),operationRef:nullableText.optional(),recordRole:nullableText.optional(),
  stockReview:nullableText.optional(),cycleIds:nullableText.optional(),revisedAt:nullableText.optional(),
  sourceVersion:amount, historyOrigin:nullableText, totalProduct:amount, totalProductUnit:nullableText,
  firstNote:nullableText, medium:nullableText, converted:nullableText, cropHa:amount, fraction:nullableText,
  latitude:amount,longitude:amount,reference:nullableText,labelVersion:nullableText,
  fertilizerKind:nullableText,phosphorus:amount,basis:nullableText,nitrogen:amount,potassium:amount,
  waterSource:nullableText,permit:nullableText,permitExpiry:nullableText,waterArea:amount,fertilizerId:nullableText,
  client:nullableText,compiler:nullableText,executor:nullableText,signing:nullableText,equipmentCheck:nullableText,
  adjusted:nullableText,sprayVolume:amount,declaredTotal:amount,totalUnit:nullableText,
}
const rowV2=rowSchema.extend(extraSchema)
export const notebookSchemaV2=notebookSchema.extend({evidence:indexSchema.optional(),schemaVersion:z.literal(notebookV2),rows:z.array(rowV2)})
export function renderExportJson(envelope:ExportEnvelope) {
  return new TextEncoder().encode(JSON.stringify((envelope.schemaVersion===notebookV2?notebookSchemaV2:notebookSchema).parse(envelope),null,2))
}

const pending={areaIdentificationMethod:null,surfaceType:null,hectares:null,quantityPerHa:null,quantityPerHaUnit:null,
  registeredAt:null,registrationDelayDays:null,registrationStatus:null,registrationDeadline:null,
  useType:null,structureRef:null,structureVolumeM3:null,structureSurfaceM2:null,quantityPerUnit:null,quantityPerUnitUnit:null,
  seedQuantity:null,seedQuantityUnit:null,seedLotCode:null}
type Details=Record<string,unknown>
// Campi derivati dell'allegato Reg. UE 2023/564, solo per le righe del registro fitosanitario.
function qdcaColumns(sourceTable:string,date:string,d:Details) {
  if(sourceTable!=='treatment_register') return pending
  const useType=Object.hasOwn(USE_TYPES,String(d.use_type||'superfici'))?String(d.use_type||'superfici'):null
  // Ettari e quantità/ha valgono solo per il trattamento di superfici.
  const {hectares,quantityPerHa}=useType==='superfici'?computeTreatmentAmounts(d):{hectares:null,quantityPerHa:null}
  const structure=useType==='ambiente_chiuso'?computeStructureAmounts(d):null
  const seeds=useType==='sementi'?computeSeedAmounts(d):null
  const perUnit=structure?.quantity?{value:structure.quantity.value,unit:`${structure.quantity.unit}/${structure.basis==='m3'?'m3':'m2'}`}
    :seeds?.quantity?{value:seeds.quantity.value,unit:`${seeds.quantity.unit}/${seeds.per}`}:null
  const num=(v:unknown)=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v)
  const registeredAt=typeof d.created_at==='string'?d.created_at:null
  const reg=recordedDelay(date,registeredAt)
  return {
    areaIdentificationMethod:(d.area_identification_method as string|null)??null,surfaceType:useType==='superfici'?(d.surface_type as string|null)??null:null,
    hectares,quantityPerHa:quantityPerHa?.value??null,quantityPerHaUnit:quantityPerHa?.unit??null,
    registeredAt,registrationDelayDays:reg?.days??null,registrationStatus:reg?.status??null,registrationDeadline:registrationDeadline(date),
    useType,structureRef:useType==='ambiente_chiuso'?(d.structure_ref as string|null)??null:null,
    structureVolumeM3:useType==='ambiente_chiuso'?num(d.structure_volume_m3):null,
    structureSurfaceM2:useType==='ambiente_chiuso'?num(d.structure_surface_m2):null,quantityPerUnit:perUnit?.value??null,quantityPerUnitUnit:perUnit?.unit??null,
    seedQuantity:useType==='sementi'?num(d.seed_quantity):null,
    seedQuantityUnit:useType==='sementi'?(d.seed_quantity_unit as string|null)??null:null,
    seedLotCode:useType==='sementi'?(d.seed_lot_code as string|null)??null:null,
  }
}

// Omit unrecorded quantities so historical exports retain their original fields.
export function treatmentWaterColumns(row: Record<string, unknown>): Record<string, string | number> {
  const values: Record<string, string | number> = {}
  if (typeof row.water_application_mode === 'string' && Object.hasOwn(treatmentWaterModes, row.water_application_mode)) {
    values.waterApplicationMode = row.water_application_mode
  }
  if (typeof row.water_volume_hl_per_ha === 'number') values.waterVolumeHlPerHa = row.water_volume_hl_per_ha
  if (typeof row.total_water_hl === 'number') values.totalWaterHl = row.total_water_hl
  return values
}

export function exportPdfValue(field: string, value: unknown): unknown {
  if(field==='reason' && value)return categoryLabel(value)
  if(field==='bbch')return bbchCode(value)
  if (field === 'waterApplicationMode' && typeof value === 'string' && Object.hasOwn(treatmentWaterModes, value)) {
    return treatmentWaterModes[value as keyof typeof treatmentWaterModes]
  }
  return value
}

export async function notebookRows(db:SupabaseClient, garden:{id:string; user_id?:string}, phyto:boolean,
  period:{from?:string|null;to?:string|null;includeVoided?:boolean;sharedIds?:string[];v2?:boolean;snapshot?:import("./campaignNotebookService").NotebookData}) {
  if(!garden.user_id) throw new Error('export_owner_required')
  if(period.v2 && period.sharedIds) throw new Error('private_export_only')
  // Anche la copia v1 del proprietario usa i dati storici quando l'RPC è installata.
  // Le copie pubbliche continuano a leggere solo gli ID autorizzati.
  let data=period.v2 ? period.snapshot??await notebookSnapshot(db,garden.id,garden.user_id,phyto) : undefined
  if(!period.v2 && !period.sharedIds && typeof db.rpc==='function'){
    const result=await db.rpc('notebook_snapshot',{p_garden:garden.id,p_owner:garden.user_id,p_phyto:phyto})
    if(result.error && result.error.code!=='PGRST202') throw new Error('export_snapshot_unavailable')
    if(!result.error&&Array.isArray(result.data?.treatment_register)) data=result.data
  }
  if (!data) {
    data=await loadNotebookData(db,garden.id,garden.user_id,phyto,period.sharedIds)
    if (!phyto && !period.sharedIds) {
      data.notebook_operation_records=await loadOperationRecords(db,garden.id)
    }
  }
  const parcels=new Map(data.farm_parcels?.map(p=>[p.id,p]))
  const ids=[...new Set((data.farm_parcels??[]).map(p=>String(p.farm_id)))]
  const farms=new Map<string,{cuaa:string;legal_name:string}>()
  for(let i=0;!period.v2 && i<ids.length;i+=100) {
    const result=await db.from('farm_profiles').select('id,cuaa,legal_name').eq('user_id',garden.user_id).in('id',ids.slice(i,i+100))
    if(result.error) throw new Error('export_source_unavailable:farm_profiles')
    for(const f of result.data??[]) farms.set(f.id,f)
  }
  const movements=fertilizerMovements(data.fertilizer_application_logs)
  const entries=[...buildEntries(data,period.includeVoided),...(!phyto&&!period.sharedIds?operationEntries(data):[])]
  const rows=entries.sort((a,b)=>a.date.localeCompare(b.date)||a.sourceId.localeCompare(b.sourceId)).filter(e=>
    (!period.from || e.date>=period.from) && (!period.to || e.date<=period.to)
  ).map(({date,kind,title,sourceTable,sourceId,parcelId,parcel,productionUnits,fertilization,crop,details:d,warnings})=>{
    const ctx=contextOf(d), detail=detailOf(d)
    const parcelFarms = (productionUnits?.map(unit => unit.id) ?? [parcelId]).map(id => parcels.get(id)?.farm_id)
    const farmId = parcelFarms[0]
    const commonFarmId = typeof farmId === 'string' && parcelFarms.every(id => id === farmId) ? farmId : undefined
    const farm = commonFarmId ? farms.get(commonFarmId) : undefined
    let farmName = farm?.legal_name ?? null
    let cuaa = farm?.cuaa ?? null
    if (productionUnits && Object.hasOwn(d, 'production_unit_farm_id')) {
      // Mixed-farm treatments carry a deliberate null snapshot.
      farmName = d.production_unit_farm_id && typeof d.production_unit_farm_name === 'string' ? d.production_unit_farm_name : null
      cuaa = d.production_unit_farm_id && typeof d.production_unit_cuaa === 'string' ? d.production_unit_cuaa : null
    } else if (period.v2 || ctx.origin === 'recorded') {
      const useContext = !productionUnits || (commonFarmId !== undefined && commonFarmId === ctx.farm_id)
      farmName = useContext ? ctx.farm ?? null : farmName
      cuaa = useContext ? ctx.cuaa ?? null : cuaa
    }
    const total=kind==='Trattamento'||kind==='Concimazione'?totalApplied(d):null
    const fertilizerExport = fertilization ? {
      ...(fertilization.products.some(p=>p.slurryDryAnalysis) ? {slurryNote:fertilization.products.flatMap(p=>{
        const a=p.slurryDryAnalysis
        if (!a) return []
        const volume=p.unit==='L'||p.unit==='ml'
        return [p.name+' · '+(a.dryPercent==null?'Sostanza secca mancante':a.dryPercent+'% di sostanza secca')+
          (volume ? (a.densityKgL==null?' · Densità mancante':' · '+a.densityKgL+' kg/L') : '')]
      }).join('; ')} : {}),
      fertilizerProducts:fertilization.products.map(p => `${p.name} · ${p.quantity} ${p.unit}`).join('; '),
      operator:fertilization.operators.map(p => p.name).join(', ') || null,
      equipment:fertilization.equipment.map(p => p.name).join(', ') || null,
      declaredWaterVolume:fertilization.waterVolume, declaredTotalWater:fertilization.totalWater,
    } : undefined
    const nitrate=kind==='Concimazione' && !period.sharedIds && !d.voided_at
      ? slurryNitrogen({sourceId,title,details:d,fertilization},movements) : null
    const reviewNotes=nitrate?.issues.length ? ['Reflui · confronto sospeso',...nitrate.issues] : []
    const partial=partialAreaText(sourceTable==='notebook_operation_records'?d:detail)
    const base=rowSchema.parse({
      ...(!period.sharedIds && partial ? {partialAreaDetails:partial} : {}),
      date,kind,title,sourceTable,sourceId,parcelId,parcel:productionUnits ? exportUnitLabel(productionUnits) : parcel,crop,cuaa,farm:farmName,
      fieldRowId:d.field_row_id??null,bedRowId:d.bed_row_id??null,zoneId:d.zone_id??null,
      time:d.application_time??null,eppo:d.eppo_code??null,bbch:d.bbch_stage??null,product:d.product_name??d.fertilizer_name??null,
      registrationNumber:d.registration_number??null,activeIngredient:d.active_ingredient??null,lot:d.product_lot_code??null,
      targetPest:d.target_pest??null,dose:d.dosage??null,doseUnit:d.dosage_unit??null,areaSqm:d.use_type==='sementi'||d.use_type==='ambiente_chiuso'?null:d.area_treated??d.area_applied??d.area_m2??(kind==='Irrigazione' && Number(detail.waterArea)>0 ? Number(detail.waterArea) : null),
      mixtureLiters:d.mixture_liters??null,method:d.method??d.application_method??null,intervalDays:d.pre_harvest_interval_days??null,
      operator:d.operator_name??null,license:d.license_number??null,licenseExpiry:d.license_expiry??null,
      equipment:d.equipment_name??d.equipment_type??null,serial:d.equipment_serial??null,quantity:d.quantity??d.liters_applied??null,
      unit:d.unit??(d.liters_applied!=null?'L':null),durationMinutes:d.duration_minutes??null,variety:d.variety??null,plants:d.plants_count??null,
      reason:d.reason??null,notes:d.notes??null,warnings:[...warnings,...reviewNotes].join(' · '),revision:d.revision_no??null,
      voidedAt:d.voided_at??null,voidReason:d.void_reason??null,
      ...(sourceTable==='notebook_operation_records'?{operationDetails:d.operationDetails,operationWaterDetails:d.operationWaterDetails}:{}),
      ...(d.wholeParcel===true || fertilization?.wholeParcel===true || (sourceTable==='treatment_register' && typeof d.registered_parcel_sqm==='number' && d.registered_parcel_sqm===d.area_treated) ? {wholeParcel:true}:{}),
      ...qdcaColumns(sourceTable,date,d),
      ...fertilizerExport,
      ...(nitrate?.reviews.length ? {nitrateReview:nitrate.reviews.join(' · ')} : {}),
      ...(kind==='Concimazione' ? nutrientMasses(fertilization ? fertilization.products.map(p=>{
        const row=movements.get(p.movementId)
        return row?.notebook_operation_id===sourceId ? row : undefined
      }) : [d],d.area_applied,fertilization?.products.map(p=>p.slurryDryAnalysis)) : {}),
      ...(sourceTable === 'treatment_register' ? treatmentWaterColumns(d) : {}),
    })
    if(ctx.origin==='legacy'||detail.medium==='carta'||detail.medium==='ignoto'||!!detail.firstNote){
      base.registrationDelayDays=null
      base.registrationStatus=null
      base.registrationDeadline=null
    }
    if(!period.v2) return base
    const extra=Object.fromEntries(Object.entries(extraSchema).map(([k,schema])=>[
      k,detail[k]==null?null:schema===amount?Number(detail[k]):detail[k]
    ]))
    const declared=d.application_context as unknown as Record<string,unknown>|null
    const context=declared?{situation:declared.situation??null,timeApplicability:declared.time??null,
      stageApplicability:declared.stage??null,contextReason:declared.reason??null}:{}
    return rowV2.parse({...base,...extra,...context,...(typeof d.phyto_job==='string' && !detail.workCode?{workCode:d.phyto_job}:{}),revisedAt:d.last_revision_at??null,cycleIds:Array.isArray(d.recorded_cycles)?d.recorded_cycles.join(', ')||null:null,sourceVersion:d.book_version??null,historyOrigin:ctx.origin??'legacy',
      reference:detail.reference??(productionUnits && productionUnits.length > 1 ? null : d.area_identification_method==='catastale'?
        [ctx.municipality,ctx.sheet,ctx.parcel].filter(Boolean).join(' / ')||null:ctx.pcg??null),
      fertilizerKind:detail.fertilizerKind??d.fertilizer_type??null,
      totalProduct:total?.value??null,totalProductUnit:total?.unit??null})

  })
  const source=(data as {evidence?:unknown}).evidence
  const evidence=period.v2 && !phyto && source ? evidenceIndex(source,rows,period) : undefined
  return {rows,evidence,sourceTables:[...Object.keys(data).filter(t=>t!=='evidence'),
    ...(evidence?['notebook_monitoring_register','notebook_document_links','notebook_documents']:[]),...(period.v2?['notebook_history']:ids.length?['farm_profiles']:[])]}
}

const columns:Record<string,string>={
  nitrateReview:'Verifica reflui',partialAreaDetails:'Dettaglio superfici',operationDetails:'Dettagli operazione',operationWaterDetails:'Acqua',
  situation:'Situazione',timeApplicability:'Pertinenza ora',stageApplicability:'Pertinenza BBCH',contextReason:'Fonte per ora e stadio',
  revisedAt:'Ultima revisione',workCode:'Codice intervento',operationRef:'Operazione collegata',recordRole:'Compilazione',stockReview:'Controllo giacenza',cycleIds:'Cicli',
  historyOrigin:'Origine storico',sourceVersion:'Versione',totalProduct:'Totale prodotto',totalProductUnit:'Unità totale',
  firstNote:'Prima annotazione',medium:'Supporto',converted:'Conversione',cropHa:'Coltura (ha)',fraction:'Porzione',
  latitude:'Lat.',longitude:'Lon.',reference:'Riferimento',labelVersion:'Etichetta',fertilizerKind:'Tipo concime',
  phosphorus:'Titolo (%)',basis:'Base',nitrogen:'N (%)',potassium:'K (%)',waterSource:'Fonte',permit:'Concessione',
  permitExpiry:'Scadenza concessione',waterArea:'Area irrigata (m²)',fertilizerId:'Apporto collegato',
  holder:'Titolare',buyer:'Acquirente',copyStatus:'Consegna dichiarata',copyDate:'Data consegna',copyVersion:'Versione copia',copyReceipt:'Riferimento ricevuta',
  client:'Committente',compiler:'Compilatore',executor:'Esecutore',signing:'Riferimento alla scheda o alla firma',equipmentCheck:'Scadenza controllo',
  adjusted:'Regolazione',sprayVolume:'Volume (L/ha)',declaredTotal:'Totale dichiarato',totalUnit:'Unità dichiarata',
  quantity:'Quantità',unit:'Unità',registeredAt:'Inserimento',
  farm:'Azienda',cuaa:'CUAA',fieldRowId:'Filare',bedRowId:'Aiuola',time:'Ora',
  eppo:'EPPO',bbch:'BBCH',registrationNumber:'Aut.',activeIngredient:'Sostanza',
  lot:'Lotto',targetPest:'Avversità',dose:'Dose',doseUnit:'Unità dose',areaSqm:'m²',mixtureLiters:'Miscela (L)',
  waterApplicationMode:'Volume d’acqua impiegato',waterVolumeHlPerHa:'Volume acqua (hL/ha)',totalWaterHl:'Totale acqua (hL)',
  fertilizerProducts:'Fertilizzanti e quantità',declaredWaterVolume:'Volume acqua dichiarato',declaredTotalWater:'Totale acqua dichiarato',
  method:'Metodo',intervalDays:'Carenza (gg)',operator:'Operatore',license:'Patentino',licenseExpiry:'Scadenza',
  equipment:'Macchina',serial:'Matricola',durationMinutes:'Minuti',plants:'Piante',reason:'Motivo',notes:'Note',
  areaIdentificationMethod:'Identificazione area',surfaceType:'Superficie',hectares:'Ettari',quantityPerHa:'Quantità/ha',quantityPerHaUnit:'Unità/ha',
  registrationStatus:'Registrazione',registrationDelayDays:'Giorni trascorsi',registrationDeadline:'Soglia indicativa',
  useType:'Tipo utilizzo',structureRef:'N. deposito/serra',structureVolumeM3:'Volume (m³)',structureSurfaceM2:'Superficie struttura (m²)',
  quantityPerUnit:'Quantità/unità',quantityPerUnitUnit:'Unità',seedQuantity:'Sementi trattate',seedQuantityUnit:'Unità sementi',seedLotCode:'Lotto sementi',
  revision:'Rev.',voidedAt:'ANNULLATO',voidReason:'Motivo annullamento',warnings:'Verifiche',sourceId:'ID',
}

export type NotebookPdfSection = { title: string; rows: string[][] }

const pdfWaterColumns = new Set(['sprayVolume','operationWaterDetails','mixtureLiters','waterApplicationMode','waterVolumeHlPerHa','totalWaterHl','declaredWaterVolume','declaredTotalWater'])

export function notebookPdf(envelope:ExportEnvelope, profile?: {title:string;sections:NotebookPdfSection[];irrigationSection?:string;sectionsOnly?:boolean}, printWater = true, printAreas = true, printNpk = true, areaRows=envelope.rows, printPartialAreas=envelope.schemaVersion===notebookV2) {
  const pdf=new jsPDF({orientation:'landscape',unit:'mm',format:'a4'})
  const widths=[27,52,54,140]
  let y=0
  function header(section:string) {
    if(y) pdf.addPage()
    pdf.setTextColor(17,77,69).setFontSize(15)
    pdf.text(profile?.title ?? (envelope.dataset==='phyto_register_eu'?'Registro fitosanitario':'Quaderno di campagna'),12,13)
    pdf.setFontSize(9).text('Pag. '+pdf.getNumberOfPages(),265,13)
    const heading=pdf.splitTextToSize([envelope.gardenName,envelope.period.from||'inizio',envelope.period.to||'fine',envelope.generatedAt,envelope.schemaVersion].join('  /  '),270)
    pdf.text(heading,12,20)
    y=22+heading.length*4
    pdf.setFontSize(11).text(section,12,y+3)
    y+=6
    pdf.setFillColor(227,242,238).rect(12,y,273,8,'F')
    let x=14
    pdf.setFontSize(9)
    ;['Data','Appezzamento / coltura','Operazione','Dettagli'].forEach((label,i)=>{pdf.text(label,x,y+5);x+=widths[i]})
    y+=13
    pdf.setTextColor(25,35,34)
  }
  function sectionRows(section:string, rows:string[][]) {
    header(section)
    for (const row of rows.length ? rows : [['','','Nessun dato registrato','']]) {
      const cells=row
        .map((value,i)=>pdf.splitTextToSize(String(value||'-'),widths[i]-4) as string[])
      const lines=Math.max(...cells.map(c=>c.length))
      if(y+Math.min(lines,30)*4>197) header(section)
      for(let j=0;j<lines;j++){
        if(y>197) header(section+' (segue)')
        let x=14
        cells.forEach((c,i)=>{if(c[j]) pdf.text(c[j],x,y);x+=widths[i]})
        y+=4
      }
      pdf.setDrawColor(206,221,218).line(12,y-1,285,y-1)
      y+=4
    }
  }
  for (const section of profile?.sections ?? []) sectionRows(section.title,section.rows)
  if (profile?.sectionsOnly) return new Uint8Array(pdf.output('arraybuffer'))
  if (printAreas && (envelope.dataset==='campaign_notebook' || envelope.dataset==='phyto_register_eu')) {
    const areas=notebookAreaReport(areaRows)
    if(areas)sectionRows(areas.title,areas.rows)
  }
  if (printNpk && envelope.dataset==='campaign_notebook') {
    const report=notebookNutrientReport(envelope.rows)
    if(report)sectionRows(report.title,report.rows)
  }
  for (const section of envelope.registers??[]) sectionRows(section.title,section.rows)
  if (!profile && !envelope.rows.length && !envelope.registers?.length) header('Nessuna registrazione nel periodo')
  const measureSections: Record<string,string> = {
    Semina:'Semine',Trapianto:'Trapianti',Trattamento:'Difesa fitosanitaria',
    Concimazione:'Fertilizzazioni',Irrigazione:profile?.irrigationSection??'Irrigazioni',Lavorazione:'Lavorazioni del suolo',Raccolta:'Raccolte',
  }
  for(const kind of [...kinds,'Operazione']) {
    const rows=envelope.rows.filter(row=>row.kind===kind)
    if (!rows.length && (kind==='Operazione' || !profile || (kind === 'Irrigazione' && profile.irrigationSection))) continue
    sectionRows((profile?(measureSections[kind]??kind):kind)+' ('+rows.length+')',rows.map(row=>[
      String(row.date),[row.parcel,row.crop].filter(Boolean).join(' / '),row.sourceTable==='watering_logs' ? 'Irrigazione' : String(row.title),
      Object.entries(columns).filter(([key])=>(key!=='partialAreaDetails' || printPartialAreas) &&
        (key!=='fraction' || (printPartialAreas && !row.partialAreaDetails)) && row[key]!=null && row[key]!=='' &&
        !(row.kind==='Irrigazione' && row.sourceTable==='notebook_operation_records' && row.operationWaterDetails && (key==='quantity'||key==='unit')) &&
        (printWater || (!pdfWaterColumns.has(key) && !(row.kind==='Irrigazione' && (key==='quantity'||key==='unit')))))
        .map(([key,label])=>label+' '+exportPdfValue(key,row[key])).join('  |  '),
    ]))
  }
  return new Uint8Array(pdf.output('arraybuffer'))
}
