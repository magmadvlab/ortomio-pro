import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { NextRequest } from 'next/server'
import { GET as csvGet } from '@/app/api/export/csv/route'
import { GET as adminGet } from '@/app/api/admin/overview/route'
import { renderExportCsv, renderExportPdf, type ExportEnvelope } from '@/services/regulatoryExportService.server'

const envelope: ExportEnvelope = {
  schemaVersion: 'ortomio-export-v2', generatedAt: '2026-07-17T12:00:00.000Z', timezone: 'Europe/Rome',
  gardenId: '10000000-0000-0000-0000-000000000001', gardenName: 'Orto Test', dataset: 'treatments',
  period: { from: '2026-07-01', to: '2026-07-17' }, sourceTables: ['treatment_register'],
  rows: [{ product: '=HYPERLINK("bad")', dose: 2, unit: 'L' }],
}

test('CSV includes stable metadata and neutralizes spreadsheet formulas', () => {
  const csv = new TextDecoder().decode(renderExportCsv(envelope))
  assert.match(csv, /ortomio-export-v2/)
  assert.match(csv, /Europe\/Rome/)
  assert.match(csv, /treatment_register/)
  assert.match(csv, /'=HYPERLINK/)
})

test('PDF export is a real paginated PDF payload', () => {
  const pdf = renderExportPdf({ ...envelope, rows: Array.from({ length: 140 }, (_, index) => ({ index, note: `record ${index}` })) })
  assert.equal(new TextDecoder().decode(pdf.slice(0, 5)), '%PDF-')
  assert.ok(pdf.byteLength > 1000)
})

test('anonymous garden and admin exports are rejected server-side', async () => {
  const csv = await csvGet(new NextRequest('http://localhost/api/export/csv?garden_id=10000000-0000-0000-0000-000000000001&dataset=tasks'))
  const admin = await adminGet(new NextRequest('http://localhost/api/admin/overview'))
  assert.equal(csv.status, 401)
  assert.equal(admin.status, 401)
})

test('export routes contain no mock/bypass data and require persisted audit', () => {
  const routes = readFileSync('app/api/export/handler.ts', 'utf8')
  for (const fmt of ['csv','pdf','json']) {
    assert.ok(readFileSync('app/api/export/'+fmt+'/route.ts','utf8').includes("exportFile(request, '"+fmt+"')"))
  }
  assert.doesNotMatch(routes, /mock|BYPASS_MODE|text\/plain/)
  assert.match(routes, /requireGardenAccess/)
  assert.match(routes, /export_audit_log/)
  assert.match(routes, /application\/pdf/)
})

test('certification overview has no fixed GlobalGAP progress or official certification claim', () => {
  const dashboard = readFileSync('components/certifications/CertificationsDashboard.tsx', 'utf8')
  assert.doesNotMatch(dashboard, /progress:\s*45/)
  assert.match(dashboard, /getCompleteComplianceOverview/)
  assert.match(dashboard, /non esegue submission ufficiali/)
})

test('admin actions are server-backed and provider health exposes no secret values', () => {
  const page = readFileSync('app/app/admin/page.tsx', 'utf8')
  const route = readFileSync('app/api/admin/overview/route.ts', 'utf8')
  assert.doesNotMatch(page, /Gestisci Backup|Visualizza Log|last_sign_in_at'\)/)
  assert.match(route, /requireAdmin/)
  assert.match(route, /admin_audit_log/)
  assert.match(route, /Boolean\(process\.env/)
})

test('P7 migration makes regulatory evidence append-only and excludes demo evidence', () => {
  const sql = readFileSync('supabase/migrations_archive/2026-12-11/20260717050000_p7_regulatory_exports_admin.sql', 'utf8')
  assert.match(sql, /certification_evidence_events/)
  assert.match(sql, /regulatory_events_are_append_only/)
  assert.match(sql, /source_kind IN \('observed', 'imported'\) OR certification_eligible = false/)
  assert.match(sql, /export_audit_log/)
  assert.match(sql, /admin_audit_log/)
})

test('treatments export uses the original parcel label and supports records without a parcel', async () => {
  const { loadAuthorizedExportDataset } = await import('@/services/regulatoryExportService.server')
  const rows = [
    { id: 'one', parcel_id: 'p-100', parcel_label: 'Campo Nord - Fg. 007 part. 24', water_application_mode:'fertigation', water_volume_hl_per_ha:2.5, total_water_hl:7.25 },
    { id: 'two', parcel_id: null, parcel_label: null },
    { id: 'multi', parcel_id: 'p-100', parcel_label: 'Nome singolo', production_unit_ids: ['p-100','p-200'],
      production_unit_labels: ['Campo storico','Serra storica'] },
  ]
  const query = {
    select(columns: string) {
      assert.ok(columns.split(',').includes('parcel_id'))
      assert.ok(columns.split(',').includes('parcel_label'))
      assert.ok(columns.includes('water_application_mode,water_volume_hl_per_ha,total_water_hl'))
      return this
    },
    eq(column: string, value: string) {
      assert.equal(column, 'garden_id')
      assert.equal(value, 'garden-a')
      return this
    },
    order: async () => ({ data: rows, error: null }),
  }
  const client = { from(table: string) { assert.equal(table, 'treatment_register'); return query } }
  const output = await loadAuthorizedExportDataset(client as unknown as Parameters<typeof loadAuthorizedExportDataset>[0], { id: 'garden-a' }, 'treatments')
  assert.equal(output.rows[0].parcelId, 'p-100')
  assert.equal(output.rows[0].waterApplicationMode,'fertigation')
  assert.match(new TextDecoder().decode(renderExportPdf(output)),/Fertirrigazione/)
  assert.deepEqual([output.rows[0].waterVolumeHlPerHa,output.rows[0].totalWaterHl],[2.5,7.25])
  assert.ok(!Object.hasOwn(output.rows[1],'totalWaterHl'))
  assert.equal(output.rows[1].parcel, null)
  assert.equal(output.rows.length, 3)
  assert.equal(output.rows[2].parcelId, null)
  assert.equal(output.rows[2].parcel, 'Campo storico [p-100], Serra storica [p-200]')
  for (const payload of [renderExportCsv(output), renderExportPdf(output)]) {
    assert.match(new TextDecoder().decode(payload), /Campo Nord - Fg\. 007 part\. 24/)
  }
})

test('l’export generico conserva i filtri sullo schema precedente e rifiuta errori di accesso', async () => {
  const { loadAuthorizedExportDataset } = await import('@/services/regulatoryExportService.server')
  const seen: string[] = []
  let denied = false
  let waterMissing = true
  const db = { from() {
    let columns = ''
    return {
      select(value: string) { columns = value; return this },
      eq(key: string, value: string) { assert.deepEqual([key,value],['garden_id','g']); return this },
      order() {
        seen.push(columns)
        if (denied) return { error: { code:'42501', message:'denied' }, data:null }
        if (waterMissing && columns.includes('total_water_hl')) return { error:{ code:'42703',message:'column treatment_register.total_water_hl does not exist' }, data:null }
        if (!waterMissing && columns.includes('production_unit_ids')) return { error:{ code:'42703',message:'column treatment_register.production_unit_ids does not exist' }, data:null }
        return { error:null,data:[{ id:'old',parcel_id:'old-plot',parcel_label:'Campo storico', ...(waterMissing ? {production_unit_ids:['a','b'],production_unit_labels:['Nord','Sud']} : {total_water_hl:6.25}) }] }
      },
    }
  } } as unknown as Parameters<typeof loadAuthorizedExportDataset>[0]
  const previous = (await loadAuthorizedExportDataset(db,{id:'g'},'treatments')).rows[0]
  assert.equal(previous.parcel,'Nord [a], Sud [b]')
  assert.ok(!Object.hasOwn(previous,'totalWaterHl'))
  assert.equal(seen.length,2)
  waterMissing = false
  const waterOnly = (await loadAuthorizedExportDataset(db,{id:'g'},'treatments')).rows[0]
  assert.equal(waterOnly.parcel,'Campo storico')
  assert.equal(waterOnly.totalWaterHl,6.25)
  assert.equal(seen.length,4)
  denied = true
  await assert.rejects(loadAuthorizedExportDataset(db,{id:'g'},'treatments'), /denied/)
  assert.equal(seen.length,5)
})
