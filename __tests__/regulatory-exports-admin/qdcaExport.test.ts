import test from 'node:test'
import assert from 'node:assert/strict'
import { loadAuthorizedExportDataset } from '@/services/regulatoryExportService.server'

const garden = { id: 'g', user_id: 'owner', name: 'Test' }
const row = { id: 'a', parcel_id: 'p', parcel_label: 'Campo', treatment_date: '2027-01-03', product_name: 'Prova',
  crop_name: 'Pomodoro', eppo_code: 'LYPES', registration_number: '123', dosage: 2, dosage_unit: 'kg_per_ha',
  area_treated: 5000, created_at: '2027-01-05T08:00:00Z', area_identification_method: 'catastale', surface_type: 'agricola' }
const sources: Record<string, object[]> = {
  farm_parcels: [{ id: 'p', farm_id: 'f' }], farm_profiles: [{ id: 'f', cuaa: '00743110157', legal_name: 'Azienda' }],
  treatment_register: [row, { id: 'b', parcel_id: 'p', treatment_date: '2027-01-03', product_name: 'Vecchio', dosage: 1,
    dosage_unit: 'kg', created_at: '2027-03-01T08:00:00Z' }],
}
const client = { from(table: string) {
  return {
    select() { return this }, eq() { return this },
    in() { return table === 'farm_profiles' ? { data: sources[table] } : this },
    order() { return this }, range(start: number) { const d = sources[table] ?? []; return { data: d.slice(start, start + 1), count: d.length } },
  }
} } as unknown as Parameters<typeof loadAuthorizedExportDataset>[0]

test('export del registro: campi derivati dell\'allegato Reg. 2023/564', async () => {
  const out = await loadAuthorizedExportDataset(client, garden, 'phyto_register_eu', { from: '2027-01-01', to: '2027-12-31' })
  const [ok, late] = out.rows
  assert.equal(ok.hectares, 0.5)
  assert.equal(ok.quantityPerHa, 2)
  assert.equal(ok.quantityPerHaUnit, 'kg')
  assert.equal(ok.areaIdentificationMethod, 'catastale')
  assert.equal(ok.surfaceType, 'agricola')
  assert.equal(ok.registrationStatus, 'ok')
  assert.equal(ok.registrationDelayDays, 2)
  assert.equal(late.hectares, null)
  assert.equal(late.quantityPerHa, null)
  assert.equal(late.registrationStatus, 'late')
  assert.match(String(late.warnings), /Metodo di identificazione area/)
  assert.match(String(late.warnings), /Quantità per ettaro/)
})
