import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseClient } from '@/lib/auth.server'
import {
  EXPORT_TIMEZONE, loadAuthorizedExportDataset, renderExportCsv, renderExportJson, renderExportPdf, sha256Hex,
} from '@/services/regulatoryExportService.server'
import { resolveShare, sharedExport } from '@/services/notebookShare.server'

const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' }
const notFound = () => NextResponse.json({ error: 'not_found' }, { status: 404, headers })

// Accesso pubblico in sola lettura per la persona contraente. Solo registro fitosanitario, senza annullati.
export async function POST(request: NextRequest) {
  try {
    const body = await request.formData().catch(() => null)
    const token = String(body?.get('token') || '')
    const format = String(body?.get('format') || 'pdf') as 'csv' | 'pdf' | 'json'
    if (!['csv', 'pdf', 'json'].includes(format) || body?.has('from') || body?.has('to') || request.nextUrl.search) {
      return NextResponse.json({ error: 'invalid_export_request' }, { status: 400, headers })
    }
    const db = getSupabaseClient()
    const share = await resolveShare(db, token)
    if (!share) return notFound()
    const { data: garden } = await db.from('gardens').select('*').eq('id', share.gardenId).eq('user_id', share.userId).maybeSingle()
    if (!garden || garden.archived_at) return notFound()
    const { from, to } = share
    const { data: permitted, error: limitError } = await db.rpc('allow_notebook_share_read', { p_id: share.shareId })
    if (limitError) throw new Error('share_limit_unavailable')
    if (!permitted) return NextResponse.json({ error: 'too_many_requests' }, { status: 429, headers: { ...headers, 'Retry-After': '60' } })

    const envelope = sharedExport(await loadAuthorizedExportDataset(db, garden, 'phyto_register_eu', { from, to, includeVoided: false, sharedIds: share.treatmentIds }), share)
    const content = { csv: renderExportCsv, pdf: renderExportPdf, json: renderExportJson }[format](envelope)
    const confirmed=await resolveShare(db,token)
    if(!confirmed || confirmed.shareId!==share.shareId) return notFound()
    const checksum = sha256Hex(content)
    const { error: auditError } = await db.from('export_audit_log').insert({
      user_id: share.userId, garden_id: share.gardenId, dataset: 'phyto_register_eu', format, schema_version: envelope.schemaVersion,
      period_from: from, period_to: to, row_count: envelope.rows.length, content_sha256: checksum,
      timezone: EXPORT_TIMEZONE, source_tables: envelope.sourceTables, share_id: share.shareId,
    })
    if (auditError) throw new Error('export_audit_failed')
    await db.rpc('touch_notebook_share', { p_id: share.shareId })
    const mime = { csv: 'text/csv; charset=utf-8', pdf: 'application/pdf', json: 'application/json; charset=utf-8' }
    return new NextResponse(Uint8Array.from(content).buffer, { headers: {
      ...headers, 'Content-Type': mime[format], 'X-OrtoMio-Schema-Version': envelope.schemaVersion, 'X-Content-SHA256': checksum,
      'Content-Disposition': `attachment; filename="registro-fitosanitario.${format}"`,
    } })
  } catch (error) {
    console.error('Registro condiviso non disponibile', error instanceof Error ? error.name : 'error')
    return NextResponse.json({ error: 'export_unavailable' }, { status: 503, headers })
  }
}
