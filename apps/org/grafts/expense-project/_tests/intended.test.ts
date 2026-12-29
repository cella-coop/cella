// What expense-project's panel on an expense's page shows at once as its
// form's write leaves it (architecture/code.md, "Immediate intent"):
// `intended` makes the event File's command would log and evolves the
// filing shown by it, the same `evolve` replay equality holds equal to
// the fold; the read itself is untouched, for a refused write to return
// to; the coop's own, a project the panel does not offer and any other
// write it predicts none of. Run by `cella test slice expense-project`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Filed } from '../shared/models/index.ts'

const projects = [
  { id: 'pr-atelier', title: 'Atelier fit-out' },
  { id: 'pr-ferrand', title: 'Maison Ferrand packaging' },
]
const coops: Filed = Object.freeze({ project: null, title: null, restricted: false, projects })
const sofia = { actor: 'sofia@intended.example', day: '2041-02-01' }

test('filing it under a project shows it filed there, by its title', () => {
  assert.deepEqual(intended('rebill', coops, { ...sofia, fields: { project: 'pr-atelier' } }), { project: 'pr-atelier', title: 'Atelier fit-out', restricted: false, projects })
})

test('filing it again shows the project it moves to, the read kept for a refusal', () => {
  const filed: Filed = Object.freeze({ project: 'pr-atelier', title: 'Atelier fit-out', restricted: false, projects })
  const moved = intended('rebill', filed, { ...sofia, fields: { project: 'pr-ferrand' } })
  assert.deepEqual(moved, { project: 'pr-ferrand', title: 'Maison Ferrand packaging', restricted: false, projects })
  assert.equal(filed.project, 'pr-atelier')
  // Whoever files it, the browser predicts; whether it is their own
  // expense is the rules' and the guard's.
  assert.equal(intended('rebill', filed, { actor: 'hugo@intended.example', day: sofia.day, fields: { project: 'pr-ferrand' } })?.project, 'pr-ferrand')
})

test('the coop\'s own, a project it does not offer, and any other write, predict none', () => {
  const filed: Filed = { project: 'pr-atelier', title: 'Atelier fit-out', restricted: false, projects }
  assert.equal(intended('rebill', filed, { ...sofia, fields: { project: '' } }), null)
  assert.equal(intended('rebill', filed, { ...sofia, fields: { project: 'pr-archived' } }), null)
  for (const action of ['submit', 'capture', 'attach']) {
    assert.equal(intended(action, coops, { ...sofia, fields: { project: 'pr-atelier' } }), null, action)
  }
})

test('filing one under a project its reader cannot read shows it filed where it moves, Restricted no longer', () => {
  const hidden: Filed = Object.freeze({ project: null, title: null, restricted: true, projects })
  assert.deepEqual(intended('rebill', hidden, { ...sofia, fields: { project: 'pr-atelier' } }), { project: 'pr-atelier', title: 'Atelier fit-out', restricted: false, projects })
})
