// The specs check: a slice declares its views by core's four specs and
// exports their handles as `views`; a module of a client app building an
// App's collections or what it extends by hand is refused, naming its
// line and the specs or extensions by handle to
// declare them by. Run with the tools' tests.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handBuilt, mints } from '../specs.mjs'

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

test("an App's extends, keyed by another's collection's name, is refused, naming its line and the extension by handle to use", () => {
  const text = `import type { App } from '@cella/org-ui'
export const app: App = {
  name: 'note-tag',
  extends: {
    notes: { columns: [] },
    people: { page: { blocks: [] } },
  },
}
`
  const out = handBuilt(file, text)
  assert.equal(out.length, 1)
  assert.match(out[0], /^apps\/org\/feats\/note\/client\/api\/views\/index\.ts:4: extends another's collection by its name/)
  assert.match(out[0], /extend\(notes, …\); extend\(people, …\),/)
  assert.equal(handBuilt(file, `const extends_ = {}\nexport const app = { name: 'note', extends: extends_ }\n`).length, 1)
})

test("a spec's views pass, and so do a slice's extensions of another's collection, each by its handle", () => {
  const text = `import { collection, extend, mounted, page, card, type ViewHandle } from '@cella/org-ui'
import { people } from '@cella/org-person/bindings'
const notes = collection('notes', { title: 'Notes', columns: [] })
const notePage = page(notes, { eyebrow: 'Note' })
export const views: ViewHandle[] = [notes, notePage, card(notes, ['title'])]
export const extensions = [extend(people, { columns: [] })]
`
  assert.deepEqual(handBuilt(file, text), [])
  assert.deepEqual(handBuilt(file, `export const app = mounted('note-tag', [], [extend(notes, {})])\n`), [])
})

test("a column naming the collection its value's record is of by a string is refused; by its handle's name it passes", () => {
  const text = `import { collection } from '@cella/org-ui'
import { circles } from '@cella/org-circle/bindings'
const notes = collection('notes', { title: 'Notes', columns: [
  { key: 'circle', label: 'Circle', kind: 'circle', record: 'circles', value: (n) => n.circle },
  { key: 'person', label: 'Person', of: 'people', value: (n) => n.person },
  { key: 'owner', label: 'Owner', record: circles.name, value: (n) => n.owner },
] })
export const views = [notes]
`
  const out = handBuilt(file, text)
  assert.equal(out.length, 2)
  assert.match(out[0], /:4: a column names the collection circles by a string; name it by its handle, imported from its owner's bindings, `record: circles\.name`/)
  assert.match(out[1], /:5: a column names the collection people by a string;.*`of: people\.name`/)
})

test("a plugin's domain event minted from a string is refused, naming the handle to hook it by; the generated registry's passes", () => {
  const plugin = { file: 'apps/org/plugins/task-meeting/ts/src/server.ts', slice: 'task-meeting', kind: 'plugin', text: "import { domainEvent, on } from '@cella/org-db'\nexport const effects = [on(domainEvent('meeting:item:agree'), async () => {})]\n" }
  const [refused, ...rest] = mints([plugin])
  assert.deepEqual(rest, [])
  assert.match(refused, /^apps\/org\/plugins\/task-meeting\/ts\/src\/server\.ts:2: mints a domain event from the string meeting:item:agree; hook it by the handle the plugin's server barrel exports, `on\(events\.<name>, run\)`/)
  const aliased = { ...plugin, text: "import { domainEvent as event } from '@cella/org-db'\nexport const agreed = event('meeting:item:agree')\n" }
  assert.equal(mints([aliased]).length, 1, 'an aliased import is read by what it imports')
  const registry = { file: 'apps/org/core/registry/ts/src/task-meeting/server.ts', slice: 'registry', kind: 'registry', text: "import { domainEvent } from '@cella/org-db'\nexport const events = { itemAgree: domainEvent('meeting:item:agree') } as const\n" }
  assert.deepEqual(mints([registry]), [])
  const hooked = { ...plugin, text: "import { on } from '@cella/org-db'\nimport { events } from '@cella/plugin/task-meeting/server'\nexport const effects = [on(events.itemAgree, async () => {})]\n" }
  assert.deepEqual(mints([hooked]), [])
})

test("a graft's collection minted from another's name is refused, and so is a name two feats declare; its owner's passes", () => {
  const person = { file: 'apps/org/core/feats/person/client/api/collections.ts', slice: 'person', kind: 'feat', text: "import { collection } from '@cella/org-ui'\nexport const people = collection('people', { title: 'People', columns: [] })\n" }
  assert.deepEqual(mints([person]), [])
  const graft = { file: 'apps/org/grafts/membership-task/client/api/views/index.ts', slice: 'membership-task', kind: 'graft', text: "import { collection, extend, mounted } from '@cella/org-ui'\nexport const app = mounted('membership-task', [], [extend(collection('people', { title: 'People', columns: [] }), { columns: [] })])\n" }
  const [refused, ...rest] = mints([person, graft])
  assert.deepEqual(rest, [])
  assert.match(refused, /index\.ts:2: membership-task, a graft, mints the collection people from its name; a graft owns no collection: import its handle from the bindings of the feat that declares it/)
  const feat = { file: 'apps/org/feats/membership/client/api/collections.ts', slice: 'membership', kind: 'feat', text: "import { collection as spec } from '@cella/org-ui'\nexport const people = spec('people', { title: 'Members', columns: [] })\n" }
  const twice = mints([person, feat])
  assert.equal(twice.length, 2)
  assert.match(twice[1], /collections\.ts:2: membership declares the collection people, which person declares too; a collection is the one feat's that owns it, declared once/)
  const computed = { ...feat, text: "import { collection } from '@cella/org-ui'\nconst name = 'people'\nexport const people = collection(name, { title: 'People', columns: [] })\n" }
  assert.match(mints([computed])[0], /declares a collection by a name that is no string/)
  const shell = { file: 'apps/org/core/shells/web/src/lib/slices.ts', slice: 'web', kind: 'other', text: "import { collection } from './registry.ts'\nexport const view = collection('people')\n" }
  assert.deepEqual(mints([person, shell]), [], "a lookup of the shell's own is no mint")
})

test('a constructor called off its namespace mints as one imported by name, and a use the check cannot follow is refused', () => {
  const plugin = { file: 'apps/org/plugins/task-meeting/ts/src/server.ts', slice: 'task-meeting', kind: 'plugin' }
  const event = (text) => mints([{ ...plugin, text }])
  const spaced = event("import * as db from '@cella/org-db'\nexport const effects = [db.on(db.domainEvent('meeting:item:agree'), async () => {})]\n")
  assert.equal(spaced.length, 1)
  assert.match(spaced[0], /server\.ts:2: mints a domain event from the string meeting:item:agree; hook it by the handle/)
  assert.match(event("import * as db from '@cella/org-db'\nexport const agreed = db['domainEvent']('meeting:item:agree')\n")[0], /mints a domain event from the string meeting:item:agree/)
  assert.match(event("import db from '@cella/org-db'\nexport const agreed = db.domainEvent('meeting:item:agree')\n")[0], /mints a domain event from the string meeting:item:agree/, 'a default import is read as the namespace')
  assert.match(event("import * as db from '@cella/org-db'\nconst kit = db\nconst { on, ...rest } = kit\nconst { domainEvent: event } = rest\nexport const effects = [on(event('meeting:item:agree'), async () => {})]\n")[0], /:5: mints a domain event from the string meeting:item:agree/, 'a namespace renamed, its rest and a constructor destructured off it are followed')
  assert.match(event("import * as db from '@cella/org-db'\nconst mint = db.domainEvent\nexport const agreed = mint('meeting:item:agree')\n")[0], /:3: mints a domain event from the string meeting:item:agree/)

  const graft = { file: 'apps/org/grafts/membership-task/client/api/views/index.ts', slice: 'membership-task', kind: 'graft' }
  const person = { file: 'apps/org/core/feats/person/client/api/collections.ts', slice: 'person', kind: 'feat', text: "import { collection } from '@cella/org-ui'\nexport const people = collection('people', { title: 'People', columns: [] })\n" }
  const [refused, ...rest] = mints([person, { ...graft, text: "import * as ui from '@cella/org-ui'\nexport const app = ui.mounted('membership-task', [], [ui.extend(ui.collection('people', { title: 'People', columns: [] }), { columns: [] })])\n" }])
  assert.deepEqual(rest, [])
  assert.match(refused, /index\.ts:2: membership-task, a graft, mints the collection people from its name/)
  const twice = mints([person, { file: 'apps/org/feats/membership/client/api/collections.ts', slice: 'membership', kind: 'feat', text: "import * as ui from '@cella/org-ui'\nexport const people = ui.collection('people', { title: 'Members', columns: [] })\n" }])
  assert.match(twice[1], /membership declares the collection people, which person declares too/)

  const unread = (text) => mints([{ ...graft, text }]).map((r) => r.match(/where the check cannot read what it mints, `(.*)`;/)?.[1])
  assert.deepEqual(unread("import * as ui from '@cella/org-ui'\nconst k = 'collection'\nexport const people = ui[k]('people', {})\n"), ['ui[k]'])
  assert.deepEqual(unread("import * as ui from '@cella/org-ui'\nexport const people = Reflect.get(ui, 'collection')('people', {})\n"), ["Reflect.get(ui, 'collection')"])
  assert.deepEqual(unread("import { collection } from '@cella/org-ui'\nexport const people = [collection].map((c) => c('people', {}))\n"), ['[collection]'])
  assert.deepEqual(unread("import * as ui from '@cella/org-ui'\nexport const mint = ui.collection\n"), ['ui.collection'])
  assert.deepEqual(unread("import { collection } from '@cella/org-ui'\nexport { collection as spec }\n"), ['collection as spec'])
  assert.deepEqual(unread("export const people = import('@cella/org-ui').then((ui) => ui.collection('people', {}))\n"), ["import('@cella/org-ui')"])
  assert.deepEqual(unread("import * as db from '@cella/org-db'\nexport const agreed = (await import('@cella/org-db')).domainEvent('meeting:item:agree')\n"), ["import('@cella/org-db')"])

  assert.deepEqual(mints([{ ...graft, text: "import * as ui from '@cella/org-ui'\nimport { people } from '@cella/org-person/bindings'\ntype C = ReturnType<typeof ui.collection>\nconst c: C = people\nexport const app = ui.mounted('membership-task', [], [ui.extend(c, { columns: [] })])\n" }]), [], 'other members, and the constructor in a type, pass')
  assert.deepEqual(mints([{ file: 'apps/org/core/registry/ts/src/task-meeting/server.ts', slice: 'registry', kind: 'registry', text: "import * as db from '@cella/org-db'\nexport const events = { itemAgree: db.domainEvent('meeting:item:agree') } as const\n" }]), [], "the generated registry's passes")
})
