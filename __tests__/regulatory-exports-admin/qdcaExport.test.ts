import test from 'node:test'
import assert from 'node:assert/strict'
import { loadAuthorizedExportDataset, renderExportJson, renderExportCsv, renderExportPdf } from '@/services/regulatoryExportService.server'

const garden = { id: 'g', user_id: 'owner', name: 'Test' }
const row = { id: 'a', parcel_id: 'p', parcel_label: 'Campo', treatment_date: '2027-01-03', product_name: 'Prova',
  crop_name: 'Pomodoro', eppo_code: 'LYPES', registration_number: '123', dosage: 2, dosage_unit: 'kg_per_ha',
  area_treated: 5000, created_at: '2027-01-05T08:00:00Z', area_identification_method: 'catastale', surface_type: 'agricola' }
const sources: Record<string, object[]> = {
  farm_parcels: [{ id: 'p', farm_id: 'f' }], farm_profiles: [{ id: 'f', cuaa: '00743110157', legal_name: 'Azienda' }],
  treatment_register: [row,
    { id: 'c', parcel_id: 'p', treatment_date: '2027-01-03', product_name: 'Serra', crop_name: 'Pomodoro', dosage: 500, dosage_unit: 'ml',
      created_at: '2027-01-04T08:00:00Z', use_type: 'ambiente_chiuso', area_identification_method: 'altro', structure_ref: 'Serra 3',
      structure_volume_m3: 250, seed_quantity: 9, seed_quantity_unit: 'kg' },
    { id: 'd', parcel_id: 'p', treatment_date: '2027-01-03', product_name: 'Semi', crop_name: 'Grano', dosage: 200, dosage_unit: 'ml',
      created_at: '2027-01-04T08:00:00Z', use_type: 'sementi', area_identification_method: 'altro', seed_quantity: 100,
      seed_quantity_unit: 'kg', seed_lot_code: 'L1', structure_ref: 'residuo', surface_type:'agricola', area_treated:200 },
    { id: 'b', parcel_id: 'p', treatment_date: '2027-01-03', product_name: 'Vecchio', dosage: 1,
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
  const byId = (id: string) => out.rows.find(r => r.sourceId === id)!
  const ok = byId('a'), late = byId('b')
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
  assert.equal(late.registrationDeadline, '2027-02-02')
  assert.equal(late.registrationDelayDays, 57)
  for(const render of [renderExportJson, renderExportCsv, renderExportPdf]) {
    const file=new TextDecoder().decode(render(out))
    assert.match(file, /2027-02-02/)
    assert.match(file, /Registrato in ritardo/)
    assert.doesNotMatch(file, /due_soon|Da registrare entro/)
  }
  assert.match(String(late.warnings), /Metodo di identificazione area/)
  assert.match(String(late.warnings), /Quantità per ettaro/)
})

test('export: ambiente chiuso e sementi, senza campi del tipo sbagliato', async () => {
  const out = await loadAuthorizedExportDataset(client, garden, 'phyto_register_eu', { from: '2027-01-01', to: '2027-12-31' })
  const byId = (id: string) => out.rows.find(r => r.sourceId === id)!
  const serra = byId('c'), semi = byId('d'), legacy = byId('a')
  assert.equal(serra.useType, 'ambiente_chiuso')
  assert.equal(serra.quantityPerUnit, 0.002)
  assert.equal(serra.quantityPerUnitUnit, 'L/m3')
  assert.equal(serra.structureRef, 'Serra 3')
  assert.equal(serra.seedQuantity, null) // residuo di un tipo precedente: non esportato
  assert.equal(serra.hectares, null)
  assert.doesNotMatch(String(serra.warnings), /Numero deposito/)
  assert.equal(semi.useType, 'sementi')
  assert.equal(semi.quantityPerUnit, 0.002)
  assert.equal(semi.quantityPerUnitUnit, 'L/kg')
  assert.equal(semi.seedLotCode, 'L1')
  assert.equal(semi.structureRef, null)
  assert.equal(semi.surfaceType, null)
  assert.equal(semi.areaSqm, null)
  assert.doesNotMatch(String(serra.warnings), /Superficie/)
  assert.equal(legacy.useType, 'superfici')
  assert.equal(legacy.quantityPerUnit, null)
})
