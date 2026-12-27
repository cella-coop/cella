// What invoice-project's panel on an invoice's page shows at once as its
// form's write leaves it (architecture/code.md, "Immediate intent"):
// `intended` makes the event Charge's command would log and evolves the
// charge shown by it, the same `evolve` replay equality holds equal to
// the fold; the read itself is untouched, for a refused write to return
// to; a project the panel does not offer and any other write it predicts
// none of. Run by `cella test slice invoice-project`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Charged } from '../shared/models/index.ts'

const projects = [
  { id: 'pr-atelier', title: 'Atelier fit-out' },
  { id: 'pr-ferrand', title: 'Maison Ferrand packaging' },
]
const none: Charged = Object.freeze({ project: null, projects })
const julien = { actor: 'julien@intended.example', day: '2041-02-24' }

test('naming a project shows the invoice charged to it, by its title', () => {
  assert.deepEqual(intended('charge', none, { ...julien, fields: { project: 'pr-ferrand' } }), { project: projects[1], projects })
  assert.equal(none.project, null)
})

test('moving it shows the project it moves to, the read kept for a refusal', () => {
  const charged: Charged = Object.freeze({ project: projects[0], projects })
  const moved = intended('charge', charged, { ...julien, fields: { project: 'pr-ferrand' } })
  assert.deepEqual(moved?.project, projects[1])
  assert.equal(moved?.projects, projects)
  assert.deepEqual(charged.project, projects[0])
})

test('a project it does not offer, and any other write, predict none', () => {
  assert.equal(intended('charge', none, { ...julien, fields: { project: 'pr-gone' } }), null)
  assert.equal(intended('charge', none, { ...julien, fields: {} }), null)
  for (const action of ['send', 'void', 'payment']) {
    assert.equal(intended(action, none, { ...julien, fields: { project: 'pr-ferrand' } }), null, action)
  }
})
