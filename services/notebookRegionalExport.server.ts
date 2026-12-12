import {bbchCode} from './notebookBbch'
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { buildEntries, loadNotebookData, matchesNotebookParcel } from './campaignNotebookService'
import { notebookNutrientReport } from './notebookNutrients'
import { notebookAreaReport } from './notebookAreaReport'
import { loadOperationRecords, operationEntries } from './notebookOperationEntries'
import { planPages } from './cultivationPlan'
import { regionalNotebookPrintProfiles, type RegionalNotebookPrintProfile } from './notebookPrintProfiles'
import type { ExportEnvelope } from './regulatoryExportService.server'

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/

export function selectedRegionalCycles(values: string[]) {
  return values.length >= 1 && values.length <= 100 && values.every(value=>uuid.test(value)) && new Set(values).size === values.length
}

export async function loadNotebookRegionalExport(db: SupabaseClient, envelope: ExportEnvelope,
  owner: string, profile: RegionalNotebookPrintProfile, ids: string[], printWater = true, printAreas = true, printNpk = true, printPartialAreas=false) {
  const { gardenId, period } = envelope
  const [rows, records, operations] = await Promise.all([
    planPages(offset=>db.from('notebook_production_cycles').select('id,parcel_id,cultivated_ha,fields')
      .eq('garden_id',gardenId).in('id',ids).order('id').range(offset,offset+99)),
    loadNotebookData(db,gardenId,owner), loadOperationRecords(db,gardenId),
  ])
  const cycles = rows.filter(row=>row.fields?.start && row.fields?.end &&
    (!period.from || row.fields.end >= period.from) && (!period.to || row.fields.start <= period.to))
  if (cycles.length !== ids.length) return null
  const entries = [...buildEntries(records),...operationEntries({...records,notebook_operation_records:operations})]
    .sort((a,b)=>a.date.localeCompare(b.date)||a.sourceId.localeCompare(b.sourceId)).filter(entry => (!period.from || entry.date >= period.from) &&
    (!period.to || entry.date <= period.to) && cycles.some(cycle => entry.date >= cycle.fields.start &&
      entry.date <= cycle.fields.end && matchesNotebookParcel(entry,cycle.parcel_id)))
  const exported=new Map(envelope.rows.map(row=>[JSON.stringify([row.sourceTable,row.sourceId,row.kind]),row]))
  const areaEntries=entries.map(entry=>{
    const d=entry.details
    const inScope=(entry.productionUnits??[]).every(unit=>cycles.some(c=>c.parcel_id===unit.id && c.fields.start<=entry.date && c.fields.end>=entry.date))
    const source=exported.get(JSON.stringify([entry.sourceTable,entry.sourceId,entry.kind]))
    const areaSqm=inScope && d.use_type!=='sementi' && d.use_type!=='ambiente_chiuso' ? source?.areaSqm??d.area_treated??d.area_applied??d.area_m2 : null
    return {...source,...entry,partialAreaDetails:source?.partialAreaDetails,areaSqm,outsideSelection:!inScope,wholeParcel:source?.wholeParcel===true||d.wholeParcel===true||entry.fertilization?.wholeParcel===true}
  })
  const nutrients=printNpk?notebookNutrientReport(areaEntries):null
  const summary=printAreas?notebookAreaReport(areaEntries):null
  if(summary && areaEntries.some(entry=>entry.outsideSelection)){
    summary.rows.push(['','','Limite del totale','Sono esclusi gli interventi con superficie non ripartita sui cicli selezionati.'])
  }
  return {
    title: 'Prospetto OrtoMio per ' + regionalNotebookPrintProfiles[profile],
    sectionsOnly: true,
    sources: ['notebook_production_cycles', ...new Set(entries.map(entry=>entry.sourceTable))],
    sections: [
      { title:'Perimetro del prospetto', rows:[['','','Uso del documento',
        'Riepilogo delle registrazioni selezionate, a supporto della preparazione della pratica. Usare il tracciato o il modello richiesto dall’ente.']] },
      { title:'Unità produttive selezionate', rows:cycles.map(row=>[
        row.fields.start, row.fields.name, row.fields.crop, `Fine ${row.fields.end} · ${row.cultivated_ha} ha`,
      ]) },
      ...(nutrients?[nutrients]:[]),
      ...(summary?[summary]:[]),
      { title:'Operazioni registrate', rows:areaEntries.map(entry=>[
        entry.date, entry.productionUnits?.map(unit=>unit.name).join(', ') || entry.parcel, entry.kind,
        [entry.crop,bbchCode(entry.details.bbch_stage) && 'BBCH '+bbchCode(entry.details.bbch_stage),entry.sourceTable === 'watering_logs' ? '' : entry.title, entry.details.operationDetails ? null : entry.details.method,entry.details.operator_name,
          printPartialAreas && !entry.outsideSelection ? entry.partialAreaDetails : '',
          entry.areaSqm!=null ? 'Superficie effettiva '+entry.areaSqm+' m²' : entry.outsideSelection ? 'Superficie non ripartita sui cicli selezionati' : '',
          entry.details.dosage != null ? [entry.details.dosage, entry.details.dosage_unit].filter(Boolean).join(' ') : '',
          entry.sourceTable === 'notebook_operation_records' ? entry.details.notes : '',entry.details.operationDetails,
          printWater ? entry.details.operationWaterDetails : '',
          printWater && entry.details.water_volume_hl_per_ha!=null ? entry.details.water_volume_hl_per_ha+' hL/ha' : '',
          printWater && entry.details.total_water_hl!=null ? 'Totale acqua '+entry.details.total_water_hl+' hL' : '',
          printWater && entry.details.mixture_liters!=null ? 'Miscela '+entry.details.mixture_liters+' L' : '',
          printWater && entry.fertilization?.waterVolume ? 'Volume acqua '+entry.fertilization.waterVolume : '',
          printWater && entry.fertilization?.totalWater ? 'Totale acqua '+entry.fertilization.totalWater : '',
          printWater && entry.details.liters_applied != null ? entry.details.liters_applied+' L' : ''].filter(Boolean).join(' · '),
      ]) },
    ],
  }
}
