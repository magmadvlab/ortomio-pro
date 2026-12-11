import test from 'node:test'
import assert from 'node:assert/strict'
import { reconcileLegacy } from '../../services/notebookLegacyReconciliation'
const identity = (v: { key: string; amount: number }) => v.key
const row = (id: string, key: string, amount = 1) => ({ id, value: { key, amount } })
test('new records become pending and replay becomes identical', () => {
  const local = [row('a','parcel')]
  assert.deepEqual(reconcileLegacy(local, [], identity).pending, local)
  const replay = reconcileLegacy(local, local, identity)
  assert.deepEqual(replay.identical, local)
  assert.equal(replay.pending.length, 0)
})
test('same id with different content is never silently overwritten', () => {
  const result = reconcileLegacy([row('a','parcel',2)], [row('a','parcel')], identity)
  assert.equal(result.conflicts[0].reason, 'id')
  assert.equal(result.pending.length, 0)
})
test('different id with same natural identity is a conflict', () => {
  const result = reconcileLegacy([row('b','parcel')], [row('a','parcel')], identity)
  assert.equal(result.conflicts[0].reason, 'identity')
})
test('duplicate local identities are all quarantined', () => {
  const result = reconcileLegacy([row('a','parcel'),row('b','parcel')], [], identity)
  assert.equal(result.conflicts.length, 2)
  assert.equal(result.pending.length, 0)
})
test('object property order does not cause a false conflict', () => {
  const result = reconcileLegacy([row('a','parcel')], [{id:'a',value:{amount:1,key:'parcel'}}], identity)
  assert.equal(result.identical.length, 1)
})
test('multiple remote matches are not silently accepted', () => {
  const result = reconcileLegacy([row('a','parcel')], [row('a','parcel'),row('b','parcel')], identity)
  assert.equal(result.conflicts.length, 1)
  assert.equal(result.pending.length, 0)
})
