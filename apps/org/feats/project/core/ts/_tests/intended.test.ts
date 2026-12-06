// What a project's page shows at once as a form's write leaves it
// (architecture.md, "Immediate intent"): `intended` makes the event the
// write's command would log and evolves the project shown by it, the same
// `evolve` replay equality holds equal to the folds; a budget and a
// completion, whose amount and milestone are their forms' fields, an
// added milestone, a body's save and a comment it predicts none of; the
// page's own progress and milestones stay its own. Run by `cella test
// slice project`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Detail } from '../shared/models/index.ts'

const shop: Detail = {
  id: 'halles-shop',
  title: 'Les Halles Paysannes, online shop',
  circle: 'web',
  started: '2041-01-12',
  due: '2041-06-30',
  currency: 'EUR',
  budget: 4_800_000,
  total: 2,
  completed: 1,
  next: 'Care and handover',
  state: 'active',
  icon: null,
  summary: 'A shop for the market hall',
  archived: null,
  milestones: [
    { id: '1', n: 1, title: 'Catalogue live', due: '2041-03-01', completed: '2041-02-27' },
    { id: '2', n: 2, title: 'Care and handover', due: '2041-06-30', completed: null },
  ],
}
const hugo = { actor: 'hugo@intended.example', day: '2041-02-24' }

test('archiving it shows the project archived on the day, all else as read', () => {
  const archived = intended('archive', shop, hugo)
  assert.deepEqual(archived, { ...shop, archived: hugo.day })
  assert.equal(archived?.milestones, shop.milestones)
  assert.equal(archived?.state, shop.state)
})

test('a project archived already keeps its first day, as evolve keeps it', () => {
  const once = { ...shop, archived: '2041-02-20' }
  assert.deepEqual(intended('archive', once, hugo), once)
})

test('a budget, a completion, an added milestone, a body save and a comment are predicted by none, and nothing is judged: a refusal is the guard\'s', () => {
  for (const action of ['create', 'budget', 'complete', 'milestone', 'icon', 'save', 'post', 'resolve', 'react']) {
    assert.equal(intended(action, shop, hugo), null, action)
  }
  // Whoever presses it, the browser predicts; the server's guard decides.
  assert.equal(intended('archive', shop, { actor: 'nobody@intended.example', day: hugo.day })?.archived, hugo.day)
})
