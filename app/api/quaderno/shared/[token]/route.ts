import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseClient } from '@/lib/auth.server'
import {
  EXPORT_TIMEZONE, loadAuthorizedExportDataset, renderExportCsv, renderExportJson, renderExportPdf, sha256Hex,
} from '@/services/regulatoryExportService.server'
import { resolveShare } from '@/services/notebookShare.server'

const validDate = (v: string | null) => v === null || (/^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v).toISOString().slice(0, 10) === v)
const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' }
const notFound = () => NextResponse.json({ error: 'not_found' }, { status: 404, headers })

// Accesso pubblico in sola lettura per la persona contraente. Solo registro fitosanitario, senza annullati.
export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params
    const format = (request.nextUrl.searchParams.get('format') || 'pdf') as 'csv' | 'pdf' | 'json'
    const from = request.nextUrl.searchParams.get('from')
    const to = request.nextUrl.searchParams.get('to')
    if (!['csv', 'pdf', 'json'].includes(format) || !validDate(from) || !validDate(to) || (from && to && from > to)) {
      return NextResponse.json({ error: 'invalid_export_request' }, { status: 400, headers })
    }
    const db = getSupabaseClient()
    const share = await resolveShare(db, token)
    if (!share) return notFound()
    const { data: garden } = await db.from('gardens').select('*').eq('id', share.gardenId).eq('user_id', share.userId).maybeSingle()
    if (!garden) return notFound()

    const envelope = await loadAuthorizedExportDataset(db, garden, 'phyto_register_eu', { from, to, includeVoided: false })
    const content = { csv: renderExportCsv, pdf: renderExportPdf, json: renderExportJson }[format](envelope)
    const checksum = sha256Hex(content)
    const { error: auditError } = await db.from('export_audit_log').insert({
      user_id: share.userId, garden_id: share.gardenId, dataset: 'phyto_register_eu', format, schema_version: envelope.schemaVersion,
      period_from: from, period_to: to, row_count: envelope.rows.length, content_sha256: checksum,
      timezone: EXPORT_TIMEZONE, source_tables: envelope.sourceTables, share_id: share.shareId,
    })
    if (auditError) throw new Error('export_audit_failed')
    await db.rpc('touch_notebook_share', { p_id: share.shareId })
    const mime = { csv: 'text/csv; charset=utf-8', pdf: 'application/pdf', json: 'application/json; charset=utf-8' }
    return new NextResponse(content.buffer as ArrayBuffer, { headers: {
      ...headers, 'Content-Type': mime[format], 'X-OrtoMio-Schema-Version': envelope.schemaVersion, 'X-Content-SHA256': checksum,
      'Content-Disposition': `inline; filename="registro-fitosanitario.${format}"`,
    } })
  } catch (error) {
    console.error('Registro condiviso non disponibile', error instanceof Error ? error.name : 'error')
    return NextResponse.json({ error: 'export_unavailable' }, { status: 503, headers })
  }
}
