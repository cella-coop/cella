// What a membership's page shows at once as a form's write leaves it
// (architecture/code.md, "Immediate intent"): `intended` makes the event the
// write's command would log and evolves the membership shown by it, the
// same `evolve` replay equality holds equal to the folds; an invitation,
// an application, a link and an erasure it predicts none of, nor a move
// its lifecycle does not make from the status shown, nor any write of a
// page holding no membership; the page's own devices stay its own. Run
// by `cella test slice membership`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Membership } from '../shared/models/index.ts'

const active: Membership = {
  member: {
    id: 'sofia@intended.example',
    address: 'sofia@intended.example',
    name: 'Sofia',
    status: 'active',
    since: '2040-03-01',
    shares: 4,
    invited: '2040-02-20',
    suspended: null,
    reinstated: null,
    exited: null,
  },
  first: { key: 'k'.repeat(64), label: 'laptop', accepted: '2040-02-21' },
  links: 0,
  devices: [],
  own: true,
}
const sofia = { actor: 'sofia@intended.example', day: '2041-02-01' }

test('withdrawing ends the membership shown as its event evolves it, the page\'s own fields untouched', () => {
  const left = intended('withdraw', active, sofia)
  assert.deepEqual(left, { ...active, member: { ...active.member, status: 'exited', exited: sofia.day } })
  assert.equal(left?.devices, active.devices)
  const suspended: Membership = { ...active, member: { ...active.member!, status: 'suspended', suspended: '2041-01-10' } }
  assert.equal(intended('withdraw', suspended, sofia)?.member?.status, 'exited')
})

test('every write but Withdraw is predicted by none, an admission, a suspension and an erasure among them, nor a page holding no membership or no data', () => {
  for (const action of ['invite', 'apply', 'link', 'erase', 'admit', 'suspend', 'reinstate', 'exclude']) {
    assert.equal(intended(action, active, sofia), null, action)
  }
  assert.equal(intended('withdraw', { ...active, member: null }, sofia), null)
  assert.equal(intended('withdraw', undefined, sofia), null)
})

test('a move its lifecycle does not make from the status shown is predicted by none, its refusal the answer\'s', () => {
  const exited: Membership = { ...active, member: { ...active.member!, status: 'exited', exited: '2041-01-31' } }
  assert.equal(intended('withdraw', exited, sofia), null)
  assert.equal(intended('withdraw', { ...active, member: { ...active.member!, status: 'invited', since: null } }, sofia), null)
})
