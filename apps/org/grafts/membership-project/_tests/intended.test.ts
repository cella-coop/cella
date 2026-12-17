// What membership-project's People popover on a project's page shows at
// once as a pick's write leaves it (architecture.md, "Immediate intent"):
// `intended` makes the event Crew's command would log and evolves the
// crew shown by it, the same `evolve` replay equality holds equal to the
// fold; the read itself is untouched, for a refused write to return to;
// a member not active, and any other write, it predicts none of. Run by
// `cella test slice membership-project`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Pot } from '../shared/models/index.ts'

const amira = { address: 'amira@intended.example', name: 'Amira' }
const hugo = { address: 'hugo@intended.example', name: 'Hugo' }
const sofia = { address: 'sofia@intended.example', name: 'Sofia' }
const members = [amira, hugo, sofia]
const pot: Pot = Object.freeze({ budget: 500000, shared: 0, remaining: 500000, shares: [], members, archived: false, lead: null, crew: [] })
const by = { actor: 'julien@intended.example', day: '2041-03-02' }

test('picking a lead and members shows the crew at once, by name in the order the page reads them', () => {
  const crewed = intended('crew', pot, { ...by, fields: { lead: sofia.address, members: `${sofia.address},${amira.address}` } })
  assert.deepEqual(crewed?.lead, sofia)
  assert.deepEqual(crewed?.crew, [amira, sofia])
  assert.equal(crewed?.members, members)
  assert.equal(pot.lead, null)
})

test('a pick replaces the crew whole, the read kept for a refusal', () => {
  const read: Pot = Object.freeze({ ...pot, lead: amira, crew: [amira, hugo] })
  const moved = intended('crew', read, { ...by, fields: { lead: amira.address, members: hugo.address } })
  assert.deepEqual(moved?.lead, amira)
  assert.deepEqual(moved?.crew, [hugo])
  assert.deepEqual(read.crew, [amira, hugo])
})

test('no lead and no members shows none', () => {
  const read: Pot = Object.freeze({ ...pot, lead: hugo, crew: [hugo] })
  const emptied = intended('crew', read, { ...by, fields: { lead: '', members: '' } })
  assert.equal(emptied?.lead, null)
  assert.deepEqual(emptied?.crew, [])
})

test('a member not active, and any other write, predict none', () => {
  assert.equal(intended('crew', pot, { ...by, fields: { lead: 'gone@intended.example', members: '' } }), null)
  assert.equal(intended('crew', pot, { ...by, fields: { lead: '', members: `${hugo.address},gone@intended.example` } }), null)
  for (const action of ['share', 'budget', 'archive']) {
    assert.equal(intended(action, pot, { ...by, fields: { lead: hugo.address, members: hugo.address } }), null, action)
  }
})
