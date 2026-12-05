// What a proposal's page shows at once as a form's write leaves it
// (architecture.md, "Immediate intent"): `intended` makes the event the
// write's command would log and evolves the proposal shown by it, the
// same `evolve` replay equality holds equal to the folds; a draft, a
// revision, an author added, a body's save and an adoption it predicts
// none of, nor a move its lifecycle does not make from the state shown;
// the page's own fields, its title, authors and revisions, stay its own.
// Run by `cella test slice proposal`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Page } from '../shared/models/index.ts'

const draft: Page = {
  id: 'p-42',
  title: 'A four-day week',
  state: 'draft',
  circle: 'ag',
  created: '2041-01-20',
  opened: null,
  ended: null,
  revision: null,
  authors: 1,
  joint: null,
  jointName: null,
  circleName: 'Assembly',
  names: [{ person: 'sofia@intended.example', name: 'Sofia' }],
  revisions: [],
  authoring: true,
  addable: [],
  moved: false,
  motion: null,
  adopted: null,
}
const sofia = { actor: 'sofia@intended.example', day: '2041-02-01' }

test('publishing and withdrawing move the proposal shown as their events evolve it, its own fields untouched', () => {
  const open = intended('publish', draft, sofia)
  assert.deepEqual(open, { ...draft, state: 'open', opened: sofia.day })
  assert.deepEqual(intended('withdraw', open as Page, { ...sofia, day: '2041-02-03' }), { ...open, state: 'withdrawn', ended: '2041-02-03' })
  assert.deepEqual(intended('withdraw', draft, sofia), { ...draft, state: 'withdrawn', ended: sofia.day })
  assert.equal(open?.names, draft.names)
})

test('a draft, a revision, an author, a body save and an adoption are predicted by none: a refusal is the guard\'s', () => {
  for (const action of ['draft', 'revise', 'author', 'save', 'adopt']) {
    assert.equal(intended(action, { ...draft, state: 'open', opened: '2041-01-25' }, sofia), null, action)
  }
  // Not its author, which the guard refuses on the server; the browser
  // predicts all the same and the answer returns it.
  assert.equal(intended('publish', { ...draft, authoring: false }, { actor: 'hugo@intended.example', day: sofia.day })?.state, 'open')
})

test('a move its lifecycle does not make from the state shown is predicted by none, its refusal the answer\'s', () => {
  assert.equal(intended('publish', { ...draft, state: 'open', opened: '2041-01-25' }, sofia), null)
  assert.equal(intended('withdraw', { ...draft, state: 'adopted', ended: '2041-01-30' }, sofia), null)
  assert.equal(intended('withdraw', { ...draft, state: 'withdrawn', ended: '2041-01-30' }, sofia), null)
})
