import { readNotebookSettings } from '@/services/notebookSettings'
import { loadNotebookRegionalExport, selectedRegionalCycles } from '@/services/notebookRegionalExport.server'
import { isNotebookPrintProfile, isRegionalNotebookPrintProfile } from '@/services/notebookPrintProfiles'
import { loadNotebookPrintProfile } from '@/services/notebookPrintProfiles.server'
import { basilicataPrintProfiles, isBasilicataPrintProfile } from '@/services/basilicataPrintProfiles'
import { loadBasilicataPrintSections } from '@/services/basilicataMeasure10.server'
import { registerSources,readRegisterReport } from '@/services/notebookRegisterReport'
import { notebookPdf } from '@/services/notebookExport.server'
import { NextRequest, NextResponse } from 'next/server'
import { accessErrorResponse, getSupabaseClient, requireGardenAccess } from '@/lib/auth.server'
import {
  EXPORT_TIMEZONE,
  ExportDataset,
  loadAuthorizedExportDataset,
  renderExportCsv, renderExportJson, renderExportPdf,
  sha256Hex,
} from '@/services/regulatoryExportService.server'

const DATASETS = new Set<ExportDataset>(['garden', 'tasks', 'diary', 'treatments', 'certification_dossier', 'campaign_notebook', 'phyto_register_eu'])
const validDate = (value: string | null) => value === null || (/^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value)

export async function exportFile(request: NextRequest, format: 'csv'|'pdf'|'json') {
  try {
    const gardenId = request.nextUrl.searchParams.get('garden_id') || ''
    const dataset = (request.nextUrl.searchParams.get('dataset') || 'tasks') as ExportDataset
    const profile = request.nextUrl.searchParams.get('profile')
    const cycles = request.nextUrl.searchParams.getAll('cycle')
    const regional = isRegionalNotebookPrintProfile(profile)
    const from = request.nextUrl.searchParams.get('from')
    const to = request.nextUrl.searchParams.get('to')
    const notebook = dataset === 'campaign_notebook' || dataset === 'phyto_register_eu'
    const includeVoided = request.nextUrl.searchParams.get('includeVoided') === 'true'
    if (profile !== null && ((!isBasilicataPrintProfile(profile) && !isNotebookPrintProfile(profile) && !regional) || format !== 'pdf' || dataset !== 'campaign_notebook' || !from || !to)) {
      return NextResponse.json({error:'invalid_export_profile'},{status:400})
    }
    if (profile === 'misura-214-basilicata' && (!from?.startsWith('2012-') || !to?.startsWith('2012-'))) {
      return NextResponse.json({error:'invalid_export_profile_period'},{status:400})
    }
    if ((regional && !selectedRegionalCycles(cycles)) || (!regional && cycles.length)) {
      return NextResponse.json({error:'invalid_export_cycles'},{status:400})
    }
    if ((!notebook && (format==='json'||includeVoided)) || !DATASETS.has(dataset) || !validDate(from) || !validDate(to) || (from && to && from > to)) {
      return NextResponse.json({ error: 'invalid_export_request' }, { status: 400 })
    }

    const { user, garden } = await requireGardenAccess(request, gardenId)
    const supabase = getSupabaseClient()
    const envelope = await loadAuthorizedExportDataset(supabase, garden, dataset, { from, to, includeVoided, v2: notebook && request.nextUrl.searchParams.get('schema')==='v2' })
    const render = {csv:renderExportCsv,pdf:renderExportPdf,json:renderExportJson}
    const mime = {csv:'text/csv; charset=utf-8',pdf:'application/pdf',json:'application/json; charset=utf-8'}
    const settings = notebook && format==='pdf' ? await readNotebookSettings(supabase,garden.id,true) : null
    const report = isBasilicataPrintProfile(profile) ? {
      ...await loadBasilicataPrintSections(supabase,garden,envelope.period,profile,settings?.print_water,settings?.print_partial_areas),
      title:basilicataPrintProfiles[profile].title,
      irrigationSection:profile==='basilicata-sra01'?'Acqua e irrigazione':undefined,
    } : isNotebookPrintProfile(profile) ? await loadNotebookPrintProfile(supabase,envelope,profile,settings?.print_water,settings?.print_areas,settings?.print_partial_areas)
      : isRegionalNotebookPrintProfile(profile) ? await loadNotebookRegionalExport(supabase,envelope,user.id,profile,cycles,settings?.print_water,settings?.print_areas,settings?.print_npk,settings?.print_partial_areas) : null
    if (regional && !report) return NextResponse.json({error:'export_cycles_not_available'},{status:422})
    if(!(report && 'sectionsOnly' in report && report.sectionsOnly) && dataset==='campaign_notebook'&&(format==='pdf'||request.nextUrl.searchParams.get('registers')==='1')){
      envelope.registers=await readRegisterReport(supabase,garden.id,from,to)
      envelope.sourceTables=[...new Set([...envelope.sourceTables,...registerSources])].sort()
    }
    const printedOperationRows = envelope.rows
    // These profiles print the operation records in dedicated sections.
    if (isBasilicataPrintProfile(profile) || profile==='tracciatura-operazioni') {
      envelope.rows=envelope.rows.filter(row=>row.sourceTable!=='notebook_operation_records' ||
        (isBasilicataPrintProfile(profile) && row.title==='Smaltimento rifiuti'))
    }
    if (report) envelope.sourceTables = [...new Set([...envelope.sourceTables,...report.sources])].sort()
    if (report && profile==='sqnpi' && settings?.sqnpi_sra01_heading) {
      report.title = 'SQNPI - SRA01 / ACA01 - Produzione integrata'
    }
    const content = settings ? notebookPdf(envelope,report??undefined,settings.print_water,settings.print_areas,settings.print_npk,printedOperationRows,settings.print_partial_areas) : render[format](envelope)
    const checksum = sha256Hex(content)
    const { error: auditError } = await supabase.from('export_audit_log').insert({
      user_id: user.id, garden_id: gardenId, dataset, format, schema_version: envelope.schemaVersion,
      period_from: from, period_to: to, row_count: (report && 'sectionsOnly' in report && report.sectionsOnly ? 0 : envelope.rows.length) +
        (envelope.registers?.reduce((sum,section)=>sum+section.rows.length,0)??0) +
        (report?.sections.slice(isBasilicataPrintProfile(profile) ? 1 : 0).reduce((sum,section)=>sum+section.rows.length,0)??0), content_sha256: checksum,
      timezone: EXPORT_TIMEZONE, source_tables: envelope.sourceTables,
    })
    if (auditError) throw new Error(`export_audit_failed:${auditError.message}`)

    return new NextResponse(content.buffer as ArrayBuffer, { headers: {
      'Content-Type': mime[format],
      'Content-Disposition': `attachment; filename="ortomio-${profile??dataset}-${new Date().toISOString().slice(0, 10)}.${format}"`,
      'Cache-Control': 'private, no-store', 'X-OrtoMio-Schema-Version': envelope.schemaVersion, 'X-Content-SHA256': checksum,
    } })
  } catch (error) {
    const access = accessErrorResponse(error)
    if (access) return access
    console.error('Export non disponibile', format, error instanceof Error ? error.name : 'error')
    return NextResponse.json({ error: 'export_unavailable' }, { status: 503 })
  }
}
