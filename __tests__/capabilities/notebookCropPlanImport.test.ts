import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cropPlanColumns, readCropPlan } from '../../services/notebookCropPlanImport'

const columns = cropPlanColumns.join(';') + '\n'
const row = 'campo-1;Ciclo 1;C1;Mais;;2026-03-01;2026-09-10;1,25'
const allowed = new Set(['campo-1'])

test('importa il modello del piano e conserva superficie e periodo', () => {
  const [cycle] = readCropPlan('\uFEFF' + columns + row, allowed)
  assert.equal(cycle.area,1.25)
  assert.equal(cycle.start,'2026-03-01')
  assert.equal(cycle.crop,'Mais')
})

test('rifiuta date impossibili, superfici ambigue e appezzamenti estranei', () => {
  for (const invalid of [row.replace('03-01','02-30'), row.replace('1,25','0x10'), row.replace('campo-1','campo-2')]) {
    assert.throws(() => readCropPlan(columns + invalid,allowed), /Riga 2/)
  }
})
