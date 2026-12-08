import test from 'node:test'
import assert from 'node:assert/strict'
import { healthScore, healthTone, signalStyle, readingTrust, isMonitoredCrop, scoreFromAlerts, LIVE_READING_MS } from '../../components/living/math'

test('health score weighs alerts and does not report unknown health as healthy', () => {
  assert.equal(healthScore(10, 0, 0, 0), 100)
  assert.equal(healthScore(10, 1, 1, 1), 40)
  assert.equal(healthScore(1, 1, 2, 5), 0)
  assert.equal(healthScore(0, 0, 0, 0), null)
  assert.equal(healthScore(2, NaN, 0, 0), null)
  assert.equal(healthScore(2, -1, 0, 0), null)
})

test('health thresholds are inclusive', () => {
  assert.deepEqual([80, 79, 50, 49].map(healthTone), ['ok', 'attenzione', 'attenzione', 'critico'])
})

test('only measured signals pulse and absent signals have no ring', () => {
  assert.ok(signalStyle('measured').pulse)
  assert.ok(signalStyle('estimated').dashed)
  for (const trust of ['simulated', 'estimated', 'absent'] as const) assert.equal(signalStyle(trust).pulse, false)
  assert.equal(signalStyle('simulated').moving, false)
  assert.equal(signalStyle('absent').ring, false)
})

test('readings need evidence, a recent timestamp and an online device for a live signal', () => {
  const now = Date.parse('2026-12-08T11:00:00Z')
  const reading = { value: 0, reading_date: '2026-12-08T10:57:00Z', is_simulated: false, provider: 'tuya' }
  assert.equal(readingTrust(reading, true, now), 'measured')
  assert.equal(readingTrust({ ...reading, is_simulated: true }, true, now), 'simulated')
  assert.equal(readingTrust({ ...reading, provider: 'estimated' }, true, now), 'estimated')
  assert.equal(readingTrust({ ...reading, provider: 'demo' }, true, now), 'simulated')
  assert.equal(readingTrust({ ...reading, provider: 'manual' }, true, now), 'absent')
  assert.equal(readingTrust({ ...reading, is_simulated: undefined }, true, now), 'absent')
  assert.equal(readingTrust(reading, false, now), 'absent')
  assert.equal(readingTrust(reading, true, Date.parse(reading.reading_date) + LIVE_READING_MS), 'absent')
  assert.equal(readingTrust(reading, true, Date.parse(reading.reading_date) - 1), 'absent')
  assert.equal(readingTrust(undefined, true, now), 'absent')
  assert.equal(readingTrust(reading, true, now + 86400000 * 3), 'absent')
  assert.equal(readingTrust({ ...reading, value: NaN }, true, now), 'absent')
})

test('health estimates stay within the current garden and include persisted warnings', () => {
  const task = { gardenId: 'a', taskType: 'Sowing', completed: false } as const
  assert.ok(isMonitoredCrop(task, 'a'))
  assert.ok(!isMonitoredCrop(task, 'b'))
  assert.ok(!isMonitoredCrop({ ...task, completed: true }, 'a'))
  assert.ok(!isMonitoredCrop({ ...task, operationalStatus: 'cancelled' }, 'a'))
  assert.equal(scoreFromAlerts(4, [{ severity: 'warning' }, { severity: 'high' }]), 25)
})
