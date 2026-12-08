import test from 'node:test'
import assert from 'node:assert/strict'
import { createUnifiedOperationsService } from '../../services/unifiedOperationsService.js'

function setup(extra: Record<string, unknown> = {}) {
  const saved: any[] = []
  const provider = {
    createTreatment: async (t: any) => { saved.push(t); return { id: 't-1', ...t } },
    getFieldRow: async () => ({ id: 'fr-1', cultivar: 'Pomodoro Datterino' }),
    ...extra,
  } as any
  return { saved, svc: createUnifiedOperationsService(provider) as any }
}
const base = { level: 'row', gardenId: 'g-1', fieldRowId: 'fr-1', operationType: 'treatment', operationDate: '2027-01-10' }

for (const unit of ['ml_per_liter', 'g_per_liter', 'g_per_sqm', 'kg_per_ha', 'l_per_ha', 'ml/L', 'g/L', 'g/m²', 'kg/ha', 'L/ha', 'ml', 'g', 'kg', 'L']) {
  test(`treatment accepts dose unit ${unit}`, async () => {
    const { saved, svc } = setup()
    await svc.createTreatmentOperation({ ...base, quantity: 2, unit })
    assert.equal(saved.length, 1)
  })
}

test('treatment rejects unknown unit', async () => {
  const { svc } = setup()
  await assert.rejects(() => svc.createTreatmentOperation({ ...base, quantity: 2, unit: 'pizza' }))
})

test('treatment keeps rate unit canonical', async () => {
  const { saved, svc } = setup()
  await svc.createTreatmentOperation({ ...base, quantity: 2, unit: 'ml/L' })
  assert.equal(saved[0].dosage_unit, 'ml_per_liter')
})

test('crop from field row cultivar', async () => {
  const { saved, svc } = setup()
  await svc.createTreatmentOperation({ ...base, quantity: 1, unit: 'g' })
  assert.equal(saved[0].crop_name, 'Pomodoro Datterino')
})

test('explicit crop wins; unknown falls back to generic', async () => {
  const a = setup(); await a.svc.createTreatmentOperation({ ...base, quantity: 1, unit: 'g', cropName: 'Vite' })
  assert.equal(a.saved[0].crop_name, 'Vite')
  const b = setup({ getFieldRow: undefined }); await b.svc.createTreatmentOperation({ ...base, fieldRowId: undefined, quantity: 1, unit: 'g' })
  assert.equal(b.saved[0].crop_name, 'Coltura generica')
})

test('reason derived, overridable', async () => {
  for (const [type, reason] of [['pest_control', 'pest_control'], ['disease_control', 'disease_control'], ['fertilization', 'nutrient'], ['weed_control', 'preventive']]) {
    const { saved, svc } = setup(); await svc.createTreatmentOperation({ ...base, quantity: 1, unit: 'g', treatmentKind: type })
    assert.equal(saved[0].reason, reason)
  }
  const { saved, svc } = setup(); await svc.createTreatmentOperation({ ...base, quantity: 1, unit: 'g', treatmentKind: 'pest_control', treatmentReason: 'curative' })
  assert.equal(saved[0].reason, 'curative')
})

test('time, operator, authorization number, pest are persisted as fields', async () => {
  const { saved, svc } = setup()
  await svc.createTreatmentOperation({ ...base, quantity: 1, unit: 'g', operationTime: '07:30', operatorName: 'Mario', operatorId: 'op-1', registrationNumber: '12345', targetPest: 'Peronospora', notes: 'x' })
  const t = saved[0]
  assert.equal(t.application_time, '07:30'); assert.equal(t.operator_name, 'Mario'); assert.equal(t.operator_id, 'op-1')
  assert.equal(t.registration_number, '12345'); assert.equal(t.target_pest, 'Peronospora')
  assert.ok(!String(t.notes).includes('Mario'))
})
