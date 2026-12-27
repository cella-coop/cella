// What a contact's page shows at once as a form's write leaves it
// (architecture/code.md, "Immediate intent"): `intended` makes the event the
// write's command would log and evolves the contact shown by it, the
// same `evolve` replay equality holds equal to the folds: Set role, the
// stage its form names or none, and Archive; a stage no role has, the
// add, the erase and a body's save it predicts none of; the page's own
// name, details and body stay its own. Run by `cella test slice contact`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intended, type Contact } from '../shared/models/index.ts'

const halles: Contact = {
  id: 'halles',
  kind: 'company',
  person: null,
  name: 'Les Halles Paysannes',
  form: 'SCIC SA',
  email: 'bonjour@halles.example',
  phone: null,
  parent: null,
  tags: ['market'],
  client: 'active',
  archived: false,
}
const roux: Contact = { ...halles, id: 'halles-roux', kind: 'person', person: 'margaux@halles.example', name: 'Margaux Roux', form: null, email: null, parent: 'halles', tags: [], client: null }
const camille = { actor: 'camille@intended.example', day: '2041-02-24' }
const given = (fields: Record<string, string>) => ({ ...camille, fields })

test('setting the role shows the stage its form names, and clearing it none, all else as read', () => {
  assert.deepEqual(intended('client', halles, given({ client: 'inactive' })), { ...halles, client: 'inactive' })
  assert.deepEqual(intended('client', halles, given({ client: '' })), { ...halles, client: null })
  const lead = intended('client', roux, given({ client: 'lead' }))
  assert.deepEqual(lead, { ...roux, client: 'lead' })
  assert.equal(lead?.name, roux.name)
})

test('archiving shows the contact archived, all else as read, and one archived already stays so', () => {
  assert.deepEqual(intended('archive', halles, given({})), { ...halles, archived: true })
  assert.deepEqual(intended('archive', roux, given({})), { ...roux, archived: true })
  const once = { ...halles, archived: true }
  assert.deepEqual(intended('archive', once, given({})), once)
})

test('a stage no role has is predicted by none, as the server refuses it', () => {
  assert.equal(intended('client', halles, given({ client: 'prospect' })), null)
})

test('the add, the erase, a body save and a comment are predicted by none, and nothing is judged: a refusal is the guard\'s', () => {
  for (const action of ['add', 'update', 'erase', 'save', 'post', 'resolve', 'react']) {
    assert.equal(intended(action, halles, given({ client: 'lead' })), null, action)
  }
  // Whoever presses it, the browser predicts; the server's guard decides.
  assert.equal(intended('archive', halles, { actor: 'nobody@intended.example', day: camille.day, fields: {} })?.archived, true)
})
