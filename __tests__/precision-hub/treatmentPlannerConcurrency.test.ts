import test from 'node:test'
import assert from 'node:assert/strict'

// Both tabs use the production PostgREST builder. Its HTTP transport is replaced in memory.
test('a stale planner tab cannot reopen or redate a registered phytosanitary treatment', async t => {
  const urlBefore = process.env.NEXT_PUBLIC_SUPABASE_URL
  const keyBefore = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://planner.invalid'
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-key'
  t.after(() => {
    if (urlBefore === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL
    else process.env.NEXT_PUBLIC_SUPABASE_URL = urlBefore
    if (keyBefore === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = keyBefore
  })

  const date = '2020-06-10'
  const row = { id: 'p1', treatment_type: 'pest_control', status: 'planned', water_application_mode: 'normal', water_volume_hl_per_ha: 2, total_water_hl: 7, actual_application_date: null as string | null, notes: '' }
  let registerBeforePatch = false
  let appliedPatches = 0
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input)
    assert.equal(url.host, 'planner.invalid')
    assert.equal(url.pathname, '/rest/v1/nutrition_treatments')
    assert.equal(url.searchParams.get('id'), 'eq.p1')
    if (init?.method === 'GET') return Response.json(row)
    assert.equal(init?.method, 'PATCH')
    if (registerBeforePatch) {
      // The first tab's register insert completes the planner between the second tab's read and write.
      Object.assign(row, { status: 'completed', actual_application_date: date })
      registerBeforePatch = false
    }
    const matches = [...url.searchParams].every(([key, filter]) => {
      if (key === 'select') return true
      const value = row[key as keyof typeof row]
      return filter === (value === null ? 'is.null' : 'eq.' + value)
    })
    if (!matches) return Response.json([])
    Object.assign(row, JSON.parse(String(init.body)))
    appliedPatches++
    return Response.json([row])
  })
  const { advancedNutritionService: planner } = await import('../../services/advancedNutritionService')
  registerBeforePatch = true
  await assert.rejects(planner.updateNutritionTreatment('p1', { status: 'in_progress', actualApplicationDate: '2020-06-11' }), /cambiato/)
  assert.equal(row.status, 'completed')
  assert.equal(row.actual_application_date, date)
  await assert.rejects(planner.updateNutritionTreatment('p1', { status: 'planned' }), /rettifica/)
  await assert.rejects(planner.updateNutritionTreatment('p1', { actualApplicationDate: '2020-06-11' }), /rettifica/)

  await assert.rejects(planner.updateNutritionTreatment('p1', { waterVolumeHlPerHa: null }), /rettifica/)
  await assert.rejects(planner.updateNutritionTreatment('p1', { totalWaterHl: 0 }), /rettifica/)
  await assert.rejects(planner.updateNutritionTreatment('p1', { waterApplicationMode: 'none' }), /rettifica/)

  // A concurrent confirmation of exactly the recorded day completes idempotently.
  Object.assign(row, { status: 'in_progress', actual_application_date: date })
  registerBeforePatch = true
  const confirmed = await planner.updateNutritionTreatment('p1', { status: 'completed', actualApplicationDate: date })
  assert.equal(confirmed.status, 'completed')
  assert.equal(confirmed.actualApplicationDate, date)
  await planner.updateNutritionTreatment('p1', { status: 'completed', actualApplicationDate: date })
  assert.equal(appliedPatches, 0)
  await planner.updateNutritionTreatment('p1', { notes: 'Controllo successivo' })
  assert.equal(row.notes, 'Controllo successivo')
  assert.equal(appliedPatches, 1)
})
