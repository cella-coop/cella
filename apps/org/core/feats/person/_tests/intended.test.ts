// What a write of a person's page shows at once, before its answer
// (architecture/code.md, "Immediate intent"): `intended` makes the entry the
// write's command would log, from its form's fields, and evolves the
// person shown by it, the same `evolve` replay equality holds equal to
// the folds: a rename shows the name typed, and a revocation the device
// revoked on the day; an empty name, a device the person does not hold,
// one revoked already and any other write it predicts none of. Run by
// `cella test slice person`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Device, type Person } from '../shared/models/index.ts'

const laptop: Device = { id: 'a'.repeat(64), key: 'a'.repeat(64), alg: 'ed25519', address: 'ines@intended.example', label: 'Laptop', enrolled: '2041-01-10', revoked: null, state: 'current' }
const phone: Device = { id: 'b'.repeat(64), key: 'b'.repeat(64), alg: 'ed25519', address: 'ines@intended.example', label: 'Phone', enrolled: '2041-01-12', revoked: null, state: 'current' }
const old: Device = { id: 'c'.repeat(64), key: 'c'.repeat(64), alg: 'ed25519', address: 'ines@intended.example', label: 'Old phone', enrolled: '2040-06-01', revoked: '2041-01-12', state: 'revoked' }
const ines: Person & { devices: Device[] } = {
  id: 'ines@intended.example',
  address: 'ines@intended.example',
  name: 'Inès Moreau',
  email: 'ines@cella.coop',
  phone: null,
  devices: [laptop, phone, old],
}
const by = { actor: ines.address, day: '2041-02-24', fields: {} }
const given = (fields: Record<string, string | string[]>) => ({ ...by, fields })

test('renaming them shows the name typed, all else as read', () => {
  const renamed = intended('profile', ines, given({ name: 'Inès Moreau-Diallo' }))
  assert.deepEqual(renamed, { ...ines, name: 'Inès Moreau-Diallo' })
  assert.equal(renamed?.devices, ines.devices)
})

test('an empty name, which its command leaves as it was, predicts none', () => {
  assert.equal(intended('profile', ines, given({ name: '' })), null)
  assert.equal(intended('profile', ines, by), null, 'no name')
  assert.equal(intended('profile', ines, given({ name: ['A', 'B'] })), null, 'two names')
})

test('revoking a device shows it revoked on the day, the others as read', () => {
  const revoked = intended('revoke', ines, given({ key: phone.key }))
  assert.deepEqual(revoked, { ...ines, devices: [laptop, { ...phone, revoked: by.day, state: 'revoked' }, old] })
  // A key typed in upper case names the same device, as the keyring reads it.
  assert.deepEqual(intended('revoke', ines, given({ key: phone.key.toUpperCase() })), revoked)
})

test('a device they do not hold, or one revoked already, predicts none', () => {
  for (const key of ['d'.repeat(64), old.key, '', 'not hex']) {
    assert.equal(intended('revoke', ines, given({ key })), null, key)
  }
})

test('any other write predicts none: its answer shows once it settles', () => {
  for (const action of ['forget', 'enrol', 'comment']) {
    assert.equal(intended(action, ines, given({ name: 'X', key: phone.key })), null, action)
  }
})
