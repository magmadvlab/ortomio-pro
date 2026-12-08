import test from 'node:test'
import assert from 'node:assert/strict'
import { seasonForDate, seasonTint, skyForHour, fieldCrops } from '../../components/living/math'

test('season boundaries follow the garden hemisphere', () => {
  const names = ['primavera', 'estate', 'autunno', 'inverno']
  for (const [i, month] of [2, 5, 8, 11].entries()) {
    assert.equal(seasonForDate(new Date(2026, month, 20), 42), names[(i + 3) % 4])
    assert.equal(seasonForDate(new Date(2026, month, 21), 0), names[i])
    assert.equal(seasonForDate(new Date(2026, month, 21), -20), names[(i + 2) % 4])
  }
  assert.notDeepEqual(seasonTint('inverno'), seasonTint('estate'))
})

test('the sun tracks daylight, with shorter winter days and twilight', () => {
  assert.ok(skyForHour(23, 'estate').isNight)
  assert.ok(!skyForHour(6.5, 'estate').isNight)
  assert.ok(skyForHour(6.5, 'inverno').isNight)
  assert.ok(skyForHour(19.5, 'inverno').isNight)
  const noon = skyForHour(12, 'estate')
  for (const hour of [7, 19]) {
    const twilight = skyForHour(hour, 'estate')
    assert.ok(twilight.sunY < noon.sunY && twilight.light < noon.light)
    assert.notEqual(twilight.top, noon.top)
  }
  assert.ok(skyForHour(7, 'estate').sunX < skyForHour(19, 'estate').sunX)
  assert.deepEqual(skyForHour(NaN, 'estate'), noon)
})

test('only active garden plants drive the illustrative field, unknown growth stays unknown', () => {
  const crop = { gardenId: 'a', status: 'healthy', plantingDate: '2026-03-01', expectedHarvestDate: '2026-03-11' }
  const time = Date.parse('2026-03-06')
  const old = [{ ...crop, gardenId: 'b' }, { ...crop, status: 'dead' }, { ...crop, status: 'harvested' }]
  assert.deepEqual(fieldCrops(old, 'a', time), { plantCount: 0, avgProgress: null })
  assert.deepEqual(fieldCrops([...old, crop], 'a', time), { plantCount: 3, avgProgress: 0.5 })
  assert.equal(fieldCrops(Array(12).fill(crop), 'a', time).plantCount, 7)
  assert.equal(fieldCrops([{ ...crop, expectedHarvestDate: '' }], 'a', time).avgProgress, null)
})
