// What a write of a meeting's page shows at once, before its answer
// (architecture/code.md, "Immediate intent"): `intended` makes the event the
// write's command would log and evolves the meeting shown by it, the
// same `evolve` replay equality holds equal to the folds: a hold or a
// cancel settles it on the day, its agenda as read; a write on a meeting
// settled already, an item added, a body's save and a comment it
// predicts none of. Run by `cella test slice meeting`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Detail } from '../shared/models/index.ts'

const weekly: Detail = {
  id: 'studio-2041-03-04',
  circle: 'studio',
  title: 'Studio weekly',
  at: '2041-03-04T10:00',
  place: 'Atelier',
  link: null,
  status: 'scheduled',
  settled: null,
  minuted: null,
  scheduled: '2041-03-01',
  items: 2,
  length: 25,
  agenda: [
    { id: '990101', n: 990101, title: 'Pipeline', presenter: 'Malik', minutes: 20 },
    { id: '990102', n: 990102, title: 'Rate card', presenter: 'Inès', minutes: 5 },
  ],
}
const malik = { actor: 'malik@intended.example', day: '2041-03-04', fields: {} }

test('holding it shows the meeting held on the day, its agenda as read', () => {
  const held = intended('hold', weekly, malik)
  assert.deepEqual(held, { ...weekly, status: 'held', settled: malik.day })
  assert.equal(held?.agenda, weekly.agenda)
})

test('cancelling it shows the meeting cancelled on the day', () => {
  assert.deepEqual(intended('cancel', weekly, malik), { ...weekly, status: 'cancelled', settled: malik.day })
})

test('a meeting settled already predicts none: its refusal shows once it settles', () => {
  for (const status of ['held', 'cancelled'] as const) {
    const settled = { ...weekly, status, settled: '2041-03-04' }
    assert.equal(intended('hold', settled, malik), null, status)
    assert.equal(intended('cancel', settled, malik), null, status)
  }
})

test('an item added, numbered by the server, and any other write predict none', () => {
  for (const action of ['item', 'move', 'remove', 'minute', 'saveBody', 'comment']) {
    assert.equal(intended(action, weekly, malik), null, action)
  }
})
