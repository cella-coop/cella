// What a document's page shows at once as its New version's save leaves
// it (architecture/code.md, "Immediate intent"): `intended` makes the event
// the write's command would log and evolves the document shown by it, the
// same `evolve` replay equality holds equal to the folds: the next
// version, numbered after the latest, dated the day, named by the draft's
// hash and not adopted; a generated document's save, an adoption, an
// edit, a comment and a create it predicts none of; the page's draft,
// comments and updates stay its own. Run by `cella test slice document`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Page } from '../shared/models/index.ts'

const card: Page = {
  id: 'rate-card',
  title: 'Rate card',
  snapshot: 'AAAA',
  draft: { v: 1, blocks: [] },
  hash: 'd'.repeat(64),
  adopted: 'rate-card@1',
  generated: null,
  versions: [
    { id: 'rate-card@2', n: 2, saved: '2041-02-20', hash: 'b'.repeat(64), adopted: false },
    { id: 'rate-card@1', n: 1, saved: '2041-01-10', hash: 'a'.repeat(64), adopted: true },
  ],
  comments: [{ id: '1', version: 'rate-card@2', author: 'ana@intended.example', at: '2041-02-21', quote: null, text: 'Fine by me.', resolved: false, anchor: null }],
  updates: [{ id: '7', receipt: 7, author: 'ana@intended.example', at: '2041-02-22' }],
}
const camille = { actor: 'camille@intended.example', day: '2041-02-24' }
const given = (fields: Record<string, string> = {}) => ({ ...camille, fields })

test('saving shows the next version, numbered after the latest, dated the day, named by the draft\'s hash and not adopted, all else as read', () => {
  const next = intended('version', card, given())
  assert.deepEqual(next, {
    ...card,
    versions: [{ id: 'rate-card@3', n: 3, saved: '2041-02-24', hash: card.hash, adopted: false }, ...card.versions],
  })
  assert.equal(next?.adopted, 'rate-card@1')
  assert.deepEqual(next?.comments, card.comments)
})

test('a document never saved shows version 1, and one saved while another flies the one after it', () => {
  const fresh: Page = { ...card, id: 'minutes', adopted: null, versions: [], comments: [] }
  const one = intended('version', fresh, given())
  assert.deepEqual(one?.versions, [{ id: 'minutes@1', n: 1, saved: '2041-02-24', hash: card.hash, adopted: false }])
  assert.deepEqual(intended('version', one!, given())?.versions.map((v) => v.id), ['minutes@2', 'minutes@1'])
})

test('a generated document\'s save, an adoption, an edit, a comment and a create are predicted by none, and nothing is judged: a refusal is the guard\'s', () => {
  assert.equal(intended('version', { ...card, generated: 'ag' }, given()), null)
  for (const action of ['adopt', 'generate', 'edit', 'comment', 'create']) {
    assert.equal(intended(action, card, given({ version: 'rate-card@2', text: 'Yes.' })), null, action)
  }
  // Whoever presses it, the browser predicts; the server's guard decides.
  assert.equal(intended('version', card, { actor: 'nobody@intended.example', day: camille.day, fields: {} })?.versions.length, 3)
})
