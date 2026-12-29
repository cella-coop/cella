// What a project's page shows at once as a form's write leaves it
// (architecture/code.md, "Immediate intent"): `intended` makes the event the
// write's command would log, from its form's fields, and evolves the
// project shown by it, the same `evolve` replay equality holds equal to
// the folds: an archive, a budget its form's amount names, read as its
// command reads it, and a completion of the milestone its form names,
// with the progress that follows; an amount its command refuses, a
// milestone the project lacks, an added milestone, a body's save and a
// comment it predicts none of. Run by `cella test slice project`.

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
const hugo = { actor: 'hugo@intended.example', day: '2041-02-24', fields: {} }
const given = (fields: Record<string, string | string[]>) => ({ ...hugo, fields })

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

test('setting its budget shows the amount its form names, in minor units as its command reads it, all else as read', () => {
  assert.deepEqual(intended('budget', shop, given({ amount: '52 000,50' })), { ...shop, budget: 5_200_050 })
  assert.deepEqual(intended('budget', shop, given({ amount: '52000' })), { ...shop, budget: 5_200_000 })
  assert.deepEqual(intended('budget', { ...shop, budget: null }, given({ amount: '1.5' })), { ...shop, budget: 150 })
})

test('an amount its command refuses predicts none: its answer shows once it settles', () => {
  for (const amount of ['', '0', '-5', '12,345', 'twelve', '1.2.3', '99999999999999999']) {
    assert.equal(intended('budget', shop, given({ amount })), null, amount)
  }
  assert.equal(intended('budget', shop, hugo), null, 'no amount')
  assert.equal(intended('budget', shop, given({ amount: ['10', '20'] })), null, 'two amounts')
})

test('completing a milestone dates it complete on the day, and the progress follows from the milestones', () => {
  const done = intended('complete', shop, given({ n: '2' }))
  assert.deepEqual(done, {
    ...shop,
    completed: 2,
    next: null,
    state: 'done',
    milestones: [shop.milestones[0], { ...shop.milestones[1]!, completed: hugo.day }],
  })
  // One complete already keeps its first day, as evolve keeps it.
  assert.deepEqual(intended('complete', shop, given({ n: '1' })), shop)
})

test('a milestone it does not have, and a write on a project archived, predict none', () => {
  for (const n of ['3', '0', '', 'one']) {
    assert.equal(intended('complete', shop, given({ n })), null, n)
  }
  const archived = { ...shop, archived: '2041-02-20' }
  assert.equal(intended('complete', archived, given({ n: '2' })), null)
  assert.equal(intended('budget', archived, given({ amount: '10' })), null)
})

test('an added milestone, an icon, a body save and a comment are predicted by none, and nothing is judged: a refusal is the guard\'s', () => {
  for (const action of ['create', 'milestone', 'icon', 'save', 'post', 'resolve', 'react']) {
    assert.equal(intended(action, shop, given({ title: 'Launch', n: '1', amount: '10' })), null, action)
  }
  // Whoever presses it, the browser predicts; the server's guard decides.
  assert.equal(intended('archive', shop, { ...hugo, actor: 'nobody@intended.example' })?.archived, hugo.day)
  assert.equal(intended('budget', shop, { ...given({ amount: '1' }), actor: 'nobody@intended.example' })?.budget, 100)
})
