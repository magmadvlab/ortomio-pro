import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { getSupabaseClient } from '../config/supabase'
import { advancedNutritionService } from '../services/advancedNutritionService'

async function main() {
  assert.equal(new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').hostname, '127.0.0.1')
  const db = getSupabaseClient()
  assert.ok(db)
  const garden = '00000000-0000-4000-8000-000000000001'
  const system = randomUUID()
  const zone = randomUUID()
  async function login(n: number) {
    const { data, error } = await db!.auth.signInWithPassword({
      email: `qdc${n}@example.invalid`, password: 'isolated-test-only-2027!',
    })
    assert.ifError(error)
    assert.equal(data.user?.id, garden.slice(0, -1) + n)
  }
  await login(1)
  try {
    assert.ifError((await db.from('irrigation_systems').insert({
      id: system, garden_id: garden, user_id: garden, name: 'Sistema di prova', water_source: 'Well',
    })).error)
    assert.ifError((await db.from('irrigation_zones').insert({
      id: zone, garden_id: garden, system_id: system, name: 'Zona di prova', area_sqm: 100,
      method: 'Drippers', flow_rate_lph: 20,
    })).error)
    async function insight() {
      return (await advancedNutritionService.getNutritionAnalytics(garden, 'month')).waterQualityInsight
    }
    assert.equal((await insight())?.sourceLabel, 'pozzo')
    assert.ifError((await db.from('irrigation_systems').update({ status: 'inactive' }).eq('id', system)).error)
    assert.equal(await insight(), undefined)
    await login(2)
    assert.equal(await insight(), undefined)
  } finally {
    await login(1)
    assert.ifError((await db.from('irrigation_zones').delete().eq('id', zone)).error)
    assert.ifError((await db.from('irrigation_systems').delete().eq('id', system)).error)
    await db.auth.signOut()
  }
  console.log('PASS sorgente pozzo, impianto inattivo e isolamento aziendale')
}

main().catch(error => { console.error(error); process.exitCode = 1 })
