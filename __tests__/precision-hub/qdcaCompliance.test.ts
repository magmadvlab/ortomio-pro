import test from 'node:test'
import assert from 'node:assert/strict'
import { computeTreatmentAmounts, missingQdcaFields, registrationStatus } from '../../services/qdcaCompliance'

test('quantità per ettaro convertita da ogni unità supportata', () => {
  const base = { area_treated: 5000 } // 0,5 ha
  assert.deepEqual(computeTreatmentAmounts({ ...base, dosage: 2, dosage_unit: 'kg_per_ha' }), { hectares: 0.5, quantityPerHa: { value: 2, unit: 'kg' } })
  assert.deepEqual(computeTreatmentAmounts({ ...base, dosage: 3, dosage_unit: 'l_per_ha' }).quantityPerHa, { value: 3, unit: 'L' })
  assert.deepEqual(computeTreatmentAmounts({ ...base, dosage: 0.3, dosage_unit: 'g_per_sqm' }).quantityPerHa, { value: 3, unit: 'kg' })
  assert.deepEqual(computeTreatmentAmounts({ ...base, dosage: 1, dosage_unit: 'kg' }).quantityPerHa, { value: 2, unit: 'kg' })
  assert.deepEqual(computeTreatmentAmounts({ ...base, dosage: 500, dosage_unit: 'g' }).quantityPerHa, { value: 1, unit: 'kg' })
  assert.deepEqual(computeTreatmentAmounts({ ...base, dosage: 1, dosage_unit: 'L' }).quantityPerHa, { value: 2, unit: 'L' })
  assert.deepEqual(computeTreatmentAmounts({ ...base, dosage: 250, dosage_unit: 'ml' }).quantityPerHa, { value: 0.5, unit: 'L' })
  assert.deepEqual(computeTreatmentAmounts({ ...base, dosage: 2, dosage_unit: 'g_per_liter', mixture_liters: 100 }).quantityPerHa, { value: 0.4, unit: 'kg' })
  assert.deepEqual(computeTreatmentAmounts({ ...base, dosage: 5, dosage_unit: 'ml_per_liter', mixture_liters: 100 }).quantityPerHa, { value: 1, unit: 'L' })
})

test('nessun numero inventato quando il dato manca o non è valido', () => {
  assert.deepEqual(computeTreatmentAmounts({ dosage: 2, dosage_unit: 'kg' }), { hectares: null, quantityPerHa: null })
  assert.deepEqual(computeTreatmentAmounts({ area_treated: 0, dosage: 2, dosage_unit: 'kg' }), { hectares: null, quantityPerHa: null })
  assert.equal(computeTreatmentAmounts({ area_treated: 100, dosage: 0, dosage_unit: 'kg' }).quantityPerHa, null)
  assert.equal(computeTreatmentAmounts({ area_treated: 100, dosage: 1, dosage_unit: 'g_per_liter' }).quantityPerHa, null)
  assert.equal(computeTreatmentAmounts({ area_treated: 100, dosage: 1, dosage_unit: 'ignota' }).quantityPerHa, null)
  assert.equal(computeTreatmentAmounts({ area_treated: '', dosage: 1, dosage_unit: 'kg' }).hectares, null)
  assert.equal(computeTreatmentAmounts({ area_treated: NaN, dosage: 1, dosage_unit: 'kg' }).hectares, null)
})

test('campi dell\'allegato mancanti', () => {
  const ok = { area_identification_method: 'catastale', surface_type: 'agricola', area_treated: 1000, dosage: 1, dosage_unit: 'kg_per_ha' }
  assert.deepEqual(missingQdcaFields(ok), [])
  assert.deepEqual(missingQdcaFields({ ...ok, area_identification_method: null }), ['Metodo di identificazione area'])
  assert.deepEqual(missingQdcaFields({ ...ok, surface_type: 'bosco' }), ['Tipo di superficie'])
  assert.deepEqual(missingQdcaFields({ ...ok, area_treated: null }), ['Ettari trattati', 'Quantità per ettaro'])
})

test('ritardo di registrazione: 30 giorni, avviso a 7 giorni dalla scadenza', () => {
  const d = '2027-01-01'
  assert.deepEqual(registrationStatus({ treatmentDate: d, now: '2027-01-10' }), { days: 9, status: 'ok' })
  assert.equal(registrationStatus({ treatmentDate: d, now: '2027-01-24' }).status, 'due_soon')
  assert.equal(registrationStatus({ treatmentDate: d, now: '2027-01-31' }).status, 'due_soon')
  assert.equal(registrationStatus({ treatmentDate: d, now: '2027-02-02' }).status, 'late')
  assert.equal(registrationStatus({ treatmentDate: d, registeredAt: '2027-01-30T10:00:00Z', now: '2027-06-01' }).status, 'ok')
  assert.equal(registrationStatus({ treatmentDate: d, registeredAt: '2027-02-15T10:00:00Z', now: '2027-06-01' }).status, 'late')
  assert.equal(registrationStatus({ treatmentDate: d, now: '2027-01-20', limitDays: 10 }).status, 'late')
  assert.equal(registrationStatus({ treatmentDate: 'x', now: '2027-01-20' }).status, 'ok')
})
