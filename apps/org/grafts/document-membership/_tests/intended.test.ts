// What document-membership's texts on a member's page show at once as
// their form's write leaves them (architecture/code.md, "Immediate intent"):
// `intended` makes the event Mark read's command would log and evolves
// the reading shown by it, the same `evolve` replay equality holds equal
// to the fold: the text read on the day, one read already keeping its
// first day; the read itself is untouched, for a refused write to return
// to; a version the texts do not hold and any other write it predicts
// none of. Run by `cella test slice document-membership`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Texts } from '../shared/models/index.ts'

const statutes = { id: 'tx-statutes', document: 'doc-statutes', title: 'The statutes', version: 'doc-statutes@2', adopted: '2041-01-10', read: null }
const charter = { id: 'tx-charter', document: 'doc-charter', title: 'The charter', version: 'doc-charter@1', adopted: '2040-11-02', read: '2040-12-01' }
const texts: Texts = Object.freeze({ texts: [statutes, charter], own: true })
const sofia = { actor: 'sofia@intended.example', day: '2041-02-01' }

test('marking a text read shows it read on the day, the read kept for a refusal', () => {
  const marked = intended('read', texts, { ...sofia, fields: { version: 'doc-statutes@2' } })
  assert.deepEqual(marked, { texts: [{ ...statutes, read: '2041-02-01' }, charter], own: true })
  assert.equal(texts.texts[0].read, null)
})

test('a text read already keeps its first day', () => {
  assert.equal(intended('read', texts, { ...sofia, fields: { version: 'doc-charter@1' } })?.texts[1].read, '2040-12-01')
  // Whoever marks it, the browser predicts; whether it is their own
  // reading is the rules' and the guard's.
  assert.equal(intended('read', texts, { actor: 'hugo@intended.example', day: sofia.day, fields: { version: 'doc-statutes@2' } })?.texts[0].read, '2041-02-01')
})

test('a version the texts do not hold, and any other write, predict none', () => {
  assert.equal(intended('read', texts, { ...sofia, fields: { version: 'doc-statutes@1' } }), null)
  assert.equal(intended('read', texts, { ...sofia, fields: {} }), null)
  for (const action of ['propose', 'apply', 'attend']) {
    assert.equal(intended(action, texts, { ...sofia, fields: { version: 'doc-statutes@2' } }), null, action)
  }
})
