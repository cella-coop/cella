// The specs check: a slice declares its views by core's four specs and
// exports their handles as `views`; a module of a client app building an
// App's collections by hand is refused, naming its line and the specs to
// declare them by. Run with the tools' tests.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handBuilt } from '../specs.mjs'

const file = 'apps/org/feats/note/client/api/views/index.ts'

test('a hand-built collection is refused, naming its line and the specs to use', () => {
  const text = `import type { App } from '@cella/org-ui'
export const app: App = {
  name: 'note',
  collections: {
    notes: { view: { title: 'Notes', columns: [] }, page: { eyebrow: 'Note' } },
    tags: { view: { title: 'Tags', columns: [] } },
  },
}
`
  const out = handBuilt(file, text)
  assert.equal(out.length, 1)
  assert.match(out[0], /^apps\/org\/feats\/note\/client\/api\/views\/index\.ts:4: builds an App's collections by hand/)
  assert.match(out[0], /collection\('notes', …\) and page\(<its handle>, …\); collection\('tags', …\),/)
  assert.match(out[0], /export their handles as `views`/)
})

test('collections set by shorthand are refused too', () => {
  assert.equal(handBuilt(file, `const collections = {}\nexport const app = { name: 'note', collections }\n`).length, 1)
})

test("a spec's views pass, and so do a slice's extensions of another's collection", () => {
  const text = `import { collection, page, card, type Added, type ViewHandle } from '@cella/org-ui'
const notes = collection('notes', { title: 'Notes', columns: [] })
const notePage = page(notes, { eyebrow: 'Note' })
export const views: ViewHandle[] = [notes, notePage, card(notes, ['title'])]
export const extensions: Record<string, Added> = { people: { columns: [] } }
`
  assert.deepEqual(handBuilt(file, text), [])
  assert.deepEqual(handBuilt(file, `export const app = { name: 'note-tag', extends: { notes: {} } }\n`), [])
})
