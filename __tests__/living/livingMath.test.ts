import test from 'node:test'
import assert from 'node:assert/strict'
import { decideLiving, moonLightPosition, growthStage, weatherSceneFor, weatherSceneFromCode, moonFractionFromDays, irrigationFlowFromDays } from '../../components/living/math'

const env = { reducedMotion: false, hasWebGL: true, saveData: false, lowEnd: false }

test('living enabled on capable device', () => assert.equal(decideLiving(env), true))
for (const key of ['reducedMotion', 'saveData', 'lowEnd'] as const) {
  test(`living disabled when ${key}`, () => assert.equal(decideLiving({ ...env, [key]: true }), false))
}
test('living disabled without WebGL', () => assert.equal(decideLiving({ ...env, hasWebGL: false }), false))

test('moon: new moon is lit from behind, full moon from front', () => {
  assert.ok(moonLightPosition(0)[2] < 0)
  assert.ok(moonLightPosition(0.5)[2] > 0)
})
test('moon: first quarter lit from the right, last quarter from the left', () => {
  assert.ok(moonLightPosition(0.25)[0] > 0)
  assert.ok(moonLightPosition(0.75)[0] < 0)
})
test('moon: phase wraps and clamps non-finite', () => {
  assert.deepEqual(moonLightPosition(1.25).map(n => +n.toFixed(6)), moonLightPosition(0.25).map(n => +n.toFixed(6)))
  assert.deepEqual(moonLightPosition(NaN), moonLightPosition(0))
})

test('growth stages follow progress', () => {
  assert.equal(growthStage(0), 'seed')
  assert.equal(growthStage(0.2), 'sprout')
  assert.equal(growthStage(0.5), 'leafy')
  assert.equal(growthStage(0.8), 'flowering')
  assert.equal(growthStage(1), 'fruiting')
})
test('growth clamps out-of-range and NaN', () => {
  assert.equal(growthStage(-3), 'seed')
  assert.equal(growthStage(9), 'fruiting')
  assert.equal(growthStage(NaN), 'seed')
})

test('weather scene mapping', () => {
  assert.equal(weatherSceneFor('Clear', true), 'sun')
  assert.equal(weatherSceneFor('Clear', false), 'moon')
  assert.equal(weatherSceneFor('Rain', true), 'rain')
  assert.equal(weatherSceneFor('Drizzle', false), 'rain')
  assert.equal(weatherSceneFor('Snow', true), 'snow')
  assert.equal(weatherSceneFor('Clouds', true), 'cloud')
  assert.equal(weatherSceneFor(undefined, true), 'sun')
})

test('weather codes (Open-Meteo) map to scenes', () => {
  assert.equal(weatherSceneFromCode(0, true), 'sun')
  assert.equal(weatherSceneFromCode(0, false), 'moon')
  assert.equal(weatherSceneFromCode(3, true), 'cloud')
  assert.equal(weatherSceneFromCode(61, true), 'rain')
  assert.equal(weatherSceneFromCode(81, true), 'rain')
  assert.equal(weatherSceneFromCode(97, true), 'rain')
  assert.equal(weatherSceneFromCode(73, true), 'snow')
  assert.equal(weatherSceneFromCode(86, true), 'snow')
  assert.equal(weatherSceneFromCode(undefined, true), 'sun')
  assert.equal(weatherSceneFromCode(NaN, false), 'moon')
})

test('moon fraction from days in cycle', () => {
  assert.equal(moonFractionFromDays(0), 0)
  assert.ok(Math.abs(moonFractionFromDays(29.53058867 / 2) - 0.5) < 1e-9)
  assert.equal(moonFractionFromDays(NaN), 0)
})

test('irrigation flow reflects recency of watering', () => {
  assert.ok(irrigationFlowFromDays(0) > irrigationFlowFromDays(2))
  assert.ok(irrigationFlowFromDays(2) > irrigationFlowFromDays(9))
  assert.equal(irrigationFlowFromDays(null), 0.1)
})
