import {bbchCode} from './notebookBbch'
import 'server-only'
import { notebookRows, notebookVersion, notebookV2, notebookPdf, exportUnitLabel, treatmentWaterColumns, exportPdfValue } from './notebookExport.server'
export { renderExportJson } from './notebookExport.server'
import { createHash } from 'node:crypto'
import type { SupabaseClient, PostgrestError, QueryData } from '@supabase/supabase-js'
import { jsPDF } from 'jspdf'

export const EXPORT_SCHEMA_VERSION = 'ortomio-export-v2'
export const EXPORT_TIMEZONE = 'Europe/Rome'
export type ExportDataset = 'garden' | 'tasks' | 'diary' | 'treatments' | 'certification_dossier' | 'campaign_notebook' | 'phyto_register_eu'

export type ExportEnvelope = {
  schemaVersion: string
  generatedAt: string
  timezone: string
  gardenId: string
  gardenName: string
  dataset: ExportDataset
  period: { from: string | null; to: string | null }
  sourceTables: string[]
  evidence?: import('./notebookEvidenceIndex').EvidenceIndex
  registers?: {title:string;rows:string[][]}[]
  rows: Array<Record<string, string | number | boolean | null>>
}

const asText = (value: unknown): string => {
  if (value === null || value === undefined) return ''
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

const csvCell = (value: unknown): string => {
  let text = asText(value)
  if (/^[=+\-@]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

interface PeriodFilterable {
  gte(column: string, value: string): this
  lte(column: string, value: string): this
}

const applyPeriod = <Q extends PeriodFilterable>(query: Q, column: string, from?: string | null, to?: string | null): Q => {
  let result = query
  if (from) result = result.gte(column, from)
  if (to) result = result.lte(column, to)
  return result
}

const ensureRows = <T>(data: T[] | null, error: PostgrestError | null, table: string): T[] => {
  if (error) throw new Error(`export_source_unavailable:${table}:${error.message || error.code || 'unknown'}`)
  return Array.isArray(data) ? data : []
}

type ExportGardenRow = {
  user_id?: string
  id: string
  name?: string
  type?: string
  garden_type?: string
  size_sqm?: number
  sizeSqMeters?: number
  coordinates?: { latitude?: number; longitude?: number }
  latitude?: number
  longitude?: number
  created_at?: string
}

export async function loadAuthorizedExportDataset(
  supabase: SupabaseClient,
  garden: ExportGardenRow,
  dataset: ExportDataset,
  period: { from?: string | null; to?: string | null; includeVoided?: boolean; sharedIds?: string[]; v2?: boolean; snapshot?: import("./campaignNotebookService").NotebookData } = {},
): Promise<ExportEnvelope> {
  let rows: ExportEnvelope['rows'] = []
  let evidence:ExportEnvelope['evidence']
  let sourceTables: string[] = []

  const notebook = dataset === 'campaign_notebook' || dataset === 'phyto_register_eu'
  if (notebook) {
    const result = await notebookRows(supabase, garden, dataset === 'phyto_register_eu', period)
    evidence = result.evidence
    rows = result.rows
    sourceTables = result.sourceTables
  } else if (dataset === 'garden') {
    sourceTables = ['gardens']
    rows = [{
      id: garden.id,
      name: garden.name || '',
      type: garden.type || garden.garden_type || '',
      sizeSqMeters: Number(garden.size_sqm ?? garden.sizeSqMeters ?? 0),
      latitude: garden.coordinates?.latitude ?? garden.latitude ?? null,
      longitude: garden.coordinates?.longitude ?? garden.longitude ?? null,
      createdAt: garden.created_at || '',
    }]
  } else if (dataset === 'tasks') {
    sourceTables = ['garden_tasks']
    const response = await applyPeriod(
      supabase.from('garden_tasks').select('id,date,plant_name,variety,task_type,completed,actual_completed_date,notes').eq('garden_id', garden.id),
      'date', period.from, period.to,
    ).order('date', { ascending: true })
    rows = ensureRows(response.data, response.error, 'garden_tasks').map(row => ({
      id: row.id, date: row.date, plant: row.plant_name, variety: row.variety,
      operation: row.task_type, completed: Boolean(row.completed), completedAt: row.actual_completed_date, notes: row.notes,
    }))
  } else if (dataset === 'diary') {
    // Updates replace the current event. Previous snapshots belong only to the audit trail.
    sourceTables = ['diary_events']
    let cursor: string | undefined
    let expected: number | undefined
    for (;;) {
      const query = applyPeriod(
        supabase.from('diary_events')
          .select('id,event_date,event_time,event_type,category,title,description,source,revision,zone_id,field_row_id,plant_id,task_id,payload,metadata',
            cursor ? {} : { count: 'exact' })
          .eq('garden_id', garden.id).eq('status', 'active').is('voided_at', null),
        'event_date', period.from, period.to,
      ).order('id').limit(500)
      if (cursor) query.gt('id', cursor)
      const { data, error, count } = await query
      const events = ensureRows(data, error, 'diary_events')
      if (!cursor && count != null) expected = count
      if (!events.length) break
      for (const event of events) {
        if (cursor && event.id <= cursor) throw new Error('diary_export_invalid_cursor')
        cursor = event.id
        // Explicit fields only. Private attachments, coordinates and raw payloads stay out of exports.
        const detail = (key: string) => asText(event.payload?.[key] ?? event.metadata?.[key])
        rows.push({
          id: event.id, date: event.event_date, time: event.event_time, type: event.event_type,
          category: event.category, title: event.title, notes: event.description, source: event.source,
          revision: event.revision, zoneId: event.zone_id, fieldRowId: event.field_row_id,
          plantId: event.plant_id, taskId: event.task_id, operation: detail('operationData'),
          results: detail('results'), weather: detail('weather_data'), agronomy: detail('agronomic_data'),
          lunarPhase: detail('lunar_phase'), recordedEvents: detail('automated_events'),
        })
      }
      if (rows.length === expected) break
    }
    if (expected !== undefined && rows.length !== expected) throw new Error('diary_export_changed')
    rows.sort((a,b) => String(a.date).localeCompare(String(b.date)) ||
      String(a.time ?? '').localeCompare(String(b.time ?? '')))
  } else if (dataset === 'treatments') {
    sourceTables = ['treatment_register']
    const legacyColumns = 'id,voided_at,treatment_date,application_time,crop_name,parcel_id,parcel_label,field_row_id,bed_row_id,product_name,active_ingredient,target_pest,dosage,dosage_unit,area_treated,method,reason,operator_name,operator_id,registration_number,product_lot_code,pre_harvest_interval_days,organic_approved,certification_compliance,notes'
    const register = supabase.from('treatment_register')
    type BaseRow = QueryData<ReturnType<typeof register.select<typeof legacyColumns>>>[number]
    type TreatmentRow = BaseRow & {production_unit_ids?:string[];production_unit_labels?:string[]}
    const optionalColumns = ['production_unit_ids','production_unit_labels','water_application_mode','water_volume_hl_per_ha','total_water_hl']
    let selected = optionalColumns
    const read = () => applyPeriod(
      register.select<string,TreatmentRow>([legacyColumns,...selected].join(',')).eq('garden_id', garden.id),
      'treatment_date', period.from, period.to,
    ).order('treatment_date', { ascending: true })
    let response = await read()
    while (response.error?.code === '42703') {
      const missing = /^column (?:treatment_register\.)?"?([a-z_]+)"? does not exist$/.exec(response.error.message)?.[1]
      if (!missing || !selected.includes(missing)) break
      selected = selected.filter(column => missing.startsWith('production_unit_') ? !column.startsWith('production_unit_') : column !== missing)
      response = await read()
    }
    rows = ensureRows(response.data, response.error, 'treatment_register').filter(row=>!row.voided_at).map(row => {
      const ids = 'production_unit_ids' in row && Array.isArray(row.production_unit_ids) ? row.production_unit_ids : []
      const labels = 'production_unit_labels' in row && Array.isArray(row.production_unit_labels) ? row.production_unit_labels : []
      const units = ids.map((id: string, index: number) => ({ id, name: String(labels[index] || id) }))
      return {
        id: row.id, date: row.treatment_date, time: row.application_time, crop: row.crop_name,
        parcelId: units.length ? (units.length === 1 ? units[0].id : null) : row.parcel_id,
        parcel: units.length ? exportUnitLabel(units) : row.parcel_label,
        fieldRowId: row.field_row_id, bedRowId: row.bed_row_id, product: row.product_name,
        activeIngredient: row.active_ingredient, targetPest: row.target_pest, dose: row.dosage, unit: row.dosage_unit,
        ...treatmentWaterColumns(row),
        areaSqm: row.area_treated, method: row.method, reason: row.reason, operator: row.operator_name, operatorId: row.operator_id,
        registrationNumber: row.registration_number, productLot: row.product_lot_code,
        preHarvestIntervalDays: row.pre_harvest_interval_days, organicApproved: row.organic_approved,
        certificationCompliance: asText(row.certification_compliance), notes: row.notes,
      }
    })
  } else {
    sourceTables = ['certifications', 'bio_certifications', 'certification_documents', 'certification_evidence_events']
    const [certs, bio, documents, events] = await Promise.all([
      supabase.from('certifications').select('id,type,status,valid_from,valid_until,certifying_body,certificate_number,updated_at').eq('garden_id', garden.id),
      supabase.from('bio_certifications').select('id,status,certification_body,certification_number,certification_date,expiry_date,compliance_score,updated_at').eq('garden_id', garden.id),
      supabase.from('certification_documents').select('id,certification_type,title,type,version,status,source_kind,source_reference,content_sha256,created_at').eq('garden_id', garden.id),
      supabase.from('certification_evidence_events').select('id,certification_type,event_type,entity_type,entity_id,operator_id,occurred_at,source_kind,certification_eligible,source_reference,payload').eq('garden_id', garden.id),
    ])
    const rawCerts = ensureRows(certs.data, certs.error, 'certifications')
    const rawBio = ensureRows(bio.data, bio.error, 'bio_certifications')
    const rawDocuments = ensureRows(documents.data, documents.error, 'certification_documents')
    const rawEvents = ensureRows(events.data, events.error, 'certification_evidence_events')
    const eligibleDocuments = rawDocuments.filter(row => row.source_kind === 'observed' || row.source_kind === 'imported')
    const eligibleEvents = rawEvents.filter(row => row.certification_eligible === true && (row.source_kind === 'observed' || row.source_kind === 'imported'))
    const anomalies = [
      ...rawCerts.filter(row => ['NON_COMPLIANT', 'EXPIRED', 'SUSPENDED'].includes(row.status)),
      ...rawBio.filter(row => ['rejected', 'expired'].includes(row.status)),
    ]
    const summary = {
      recordType: 'dossier_summary', certifications: rawCerts.length + rawBio.length,
      eligibleDocuments: eligibleDocuments.length, eligibleEvents: eligibleEvents.length,
      excludedDemoOrSimulated: (rawDocuments.length - eligibleDocuments.length) + (rawEvents.length - eligibleEvents.length),
      anomalies: anomalies.length,
    }
    const certRows = rawCerts.map(row => ({ recordType: 'certification', ...row }))
    const bioRows = rawBio.map(row => ({ recordType: 'bio_certification', ...row }))
    const documentRows = eligibleDocuments.map(row => ({ recordType: 'document', ...row }))
    const eventRows = eligibleEvents.map(row => ({ recordType: 'evidence_event', ...row, payload: asText(row.payload) }))
    rows = [summary, ...certRows, ...bioRows, ...documentRows, ...eventRows]
  }

  return {
    schemaVersion: notebook ? (period.v2 ? notebookV2 : notebookVersion) : EXPORT_SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    timezone: EXPORT_TIMEZONE,
    gardenId: garden.id,
    gardenName: garden.name || garden.id,
    dataset,
    period: { from: period.from || null, to: period.to || null },
    sourceTables,
    ...(evidence?{evidence}:{}),
    rows,
  }
}

export function renderExportCsv(envelope: ExportEnvelope): Uint8Array {
  const metadata = [
    ['schema_version', envelope.schemaVersion], ['generated_at', envelope.generatedAt],
    ['timezone', envelope.timezone], ['garden_id', envelope.gardenId], ['garden_name', envelope.gardenName],
    ['dataset', envelope.dataset], ['period_from', envelope.period.from || ''], ['period_to', envelope.period.to || ''],
    ['source_tables', envelope.sourceTables.join('|')],
  ].map(([key, value]) => `${csvCell(key)},${csvCell(value)}`)
  const headers = [...new Set(envelope.rows.flatMap(row => Object.keys(row)))]
  const body = envelope.rows.map(row => headers.map(header => csvCell(header==='bbch'?bbchCode(row[header]):row[header])).join(','))
  for(const section of envelope.registers??[]){
    body.push('',[section.title,'Data','Appezzamento','Voce','Dettagli'].map(csvCell).join(','))
    for(const row of section.rows)body.push(['',...row].map(csvCell).join(','))
  }
  const csv = ['sep=,', ...metadata, '', headers.map(csvCell).join(','), ...body].join('\r\n')
  return new TextEncoder().encode(`\uFEFF${csv}`)
}

export function renderExportPdf(envelope: ExportEnvelope): Uint8Array {
  if (envelope.schemaVersion === notebookVersion || envelope.schemaVersion === notebookV2) return notebookPdf(envelope)
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
  const margin = 14
  const pageBottom = 282
  let y = 16
  const addLine = (text: string, size = 9) => {
    pdf.setFontSize(size)
    const lines = pdf.splitTextToSize(text, 182)
    for (const line of lines) {
      if (y > pageBottom) { pdf.addPage(); y = 16 }
      pdf.text(line, margin, y)
      y += size * 0.45 + 1.5
    }
  }
  addLine('OrtoMio - Export dati', 16)
  addLine(`Schema: ${envelope.schemaVersion} | Generato: ${envelope.generatedAt} | Timezone: ${envelope.timezone}`)
  addLine(`Orto: ${envelope.gardenName} (${envelope.gardenId})`)
  addLine(`Dataset: ${envelope.dataset} | Periodo: ${envelope.period.from || 'inizio'} - ${envelope.period.to || 'fine'}`)
  addLine(`Fonti: ${envelope.sourceTables.join(', ')} | Record: ${envelope.rows.length}`)
  y += 3
  if (envelope.rows.length === 0) addLine('Nessun record disponibile per i filtri selezionati.', 10)
  envelope.rows.forEach((row, index) => {
    addLine(`${index + 1}. ${Object.entries(row).map(([key, value]) => `${key}: ${asText(exportPdfValue(key,value))}`).join(' | ')}`)
    y += 1
  })
  return new Uint8Array(pdf.output('arraybuffer'))
}

export function sha256Hex(content: Uint8Array): string {
  return createHash('sha256').update(content).digest('hex')
}
