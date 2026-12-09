import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { identityGroups, validateFarmIdentity } from '../../services/farmIdentity'

const profile = {
  ...Object.fromEntries(identityGroups.flatMap(group => group.fields.map(([key]) => [key, '']))),
  phone:'0123456', country:'Italia', postalCode:'00100', firstName:'Ada', lastName:'Rossi',
  ownerEmail:'ada@example.org', latitude:41.9, longitude:12.5, ownerNotes:'', photo:'',
}

test('la sede conserva CAP, coordinate e recapiti distinti dal titolare', () => {
  const identity = validateFarmIdentity(profile)
  assert.equal(identity.phone, '0123456')
  assert.equal(identity.postalCode, '00100')
  assert.equal(identity.ownerEmail, 'ada@example.org')
  assert.deepEqual([identity.latitude, identity.longitude], [41.9, 12.5])
  for (const patch of [{longitude:null}, {latitude:91}, {phone:'01 234'}, {postalCode:'100'}, {ownerEmail:''}]) {
    assert.throws(() => validateFarmIdentity({...profile,...patch}))
  }
})
