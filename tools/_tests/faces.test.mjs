// The faces check: other slices reach a feat only through its public
// models, sockets, plugs and view handles; an import of a feat's
// component, hook or anything else of its bindings is refused, naming the
// import and what to import instead. Run with the tools' tests.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { checkFaces, face, reached } from '../faces.mjs'

const bindings = `import { card, collection, lazy, offer, socket } from '@cella/org-ui'
import type { Note } from '../../shared/models/note.ts'
const notes = collection<Note>('notes', { title: 'Notes', columns: [] })
export const noteCard = card(notes, ['title'])
export const pinned = offer<{ person: string }>(lazy(() => import('../components/Pinned.svelte')), 'Pinned')
export const margins = socket<{ id: string }>('note', 'margins')
export const Pinned = lazy<{ person: string }>(() => import('../components/Pinned.svelte'))
export { default as Badge } from '../components/Badge.svelte'
export { useNotes } from '../hooks/useNotes.ts'
export type { Note }
`
const faces = new Map([['@cella/org-note/bindings', { feat: 'note', face: face('apps/org/feats/note/client/api/index.ts', bindings) }]])
const graft = 'apps/org/grafts/note-task/client/components/Linked.svelte'

test("a feat's face reads each export by what makes it, its types free", () => {
  assert.deepEqual(
    Object.fromEntries(face('note.ts', bindings)),
    { noteCard: 'view handle', pinned: 'plug', margins: 'socket', Pinned: 'component', Badge: 'component', useNotes: 'hook' },
  )
})

test("a graft importing a feat's component is refused, naming it and what to import instead", () => {
  const text = `<script lang="ts">\n  import { Pinned } from '@cella/org-note/bindings'\n</script>\n\n<Pinned person="p" />\n`
  const out = reached(graft, text, faces)
  assert.equal(out.length, 1)
  assert.match(out[0], /^apps\/org\/grafts\/note-task\/client\/components\/Linked\.svelte:2: imports Pinned of note's bindings, a component;/)
  assert.match(out[0], /import a plug note offers instead, `offer\(…\)` in its bindings/)
})

test('a hook, a re-exported component and a namespace import are refused too', () => {
  const file = 'apps/org/grafts/note-task/client/api/views/index.ts'
  assert.match(reached(file, `import { useNotes } from '@cella/org-note/bindings'\n`, faces)[0], /useNotes of note's bindings, a hook/)
  assert.match(reached(file, `import { Badge as B } from '@cella/org-note/bindings'\n`, faces)[0], /Badge of note's bindings, a component/)
  assert.equal(reached(file, `import * as note from '@cella/org-note/bindings'\n`, faces).length, 3)
})

test("a graft importing a feat's view handle, plug, socket or types passes, and so does a plugin through its barrel", () => {
  const text = `<script lang="ts">\n  import { noteCard, pinned, margins, type Note } from '@cella/org-note/bindings'\n  import type { Pinned } from '@cella/org-note/bindings'\n  import { status } from '@cella/org-note/models'\n</script>\n`
  assert.deepEqual(reached(graft, text, faces), [])
  const barrel = new Map([['@cella/plugin/note-task/client', faces.get('@cella/org-note/bindings')]])
  const plugin = 'apps/org/plugins/note-task/ts/src/app/index.ts'
  assert.deepEqual(reached(plugin, `import { pinned, tabs } from '@cella/plugin/note-task/client'\n`, barrel), [], "its host's socket, beside, is the host's models")
  assert.equal(reached(plugin, `import { Pinned, tabs } from '@cella/plugin/note-task/client'\n`, barrel).length, 1)
})

test("a core feat's face is read as any feat's: its component is refused through its package and the generated barrel, its handle passes", () => {
  const repo = mkdtempSync(join(tmpdir(), 'faces-'))
  const put = (path, text) => {
    mkdirSync(dirname(join(repo, path)), { recursive: true })
    writeFileSync(join(repo, path), text)
  }
  const pkg = (dir, name, exports) => put(`${dir}/package.json`, JSON.stringify({ name, exports }))
  try {
    pkg('apps/org/core/feats/person', '@cella/org-person', { './bindings': './client/api/index.ts' })
    put('apps/org/core/feats/person/client/api/index.ts', `import { collection } from '@cella/org-ui'\nexport const people = collection('people', { title: 'People', columns: [] })\nexport { default as Avatar } from '../components/Avatar.svelte'\nexport { useSeen } from '../hooks/useSeen.ts'\n`)
    pkg('apps/org/core/registry/ts', '@cella/plugin', { './person-note/client': './src/person-note/client.ts' })
    put('apps/org/core/registry/ts/src/person-note/client.ts', `export * from '@cella/org-person/bindings'\n`)
    pkg('apps/org/grafts/note-task', '@cella/graft-note-task', {})
    put('apps/org/grafts/note-task/client/components/Linked.svelte', `<script lang="ts">\n  import { Avatar, people } from '@cella/org-person/bindings'\n</script>\n`)
    pkg('apps/org/plugins/person-note/ts', '@cella/plugin-person-note', {})
    put('apps/org/plugins/person-note/ts/src/app/index.ts', `import { useSeen } from '@cella/plugin/person-note/client'\n`)
    pkg('apps/org/feats/note', '@cella/org-note', {})
    put('apps/org/feats/note/client/api/views/index.ts', `import { people } from '@cella/org-person/bindings'\n`)
    const out = checkFaces(repo, ['apps/org/core/feats/person', 'apps/org/core/registry/ts', 'apps/org/grafts/note-task', 'apps/org/plugins/person-note/ts', 'apps/org/feats/note'])
    assert.equal(out.length, 2, out.join('\n'))
    assert.match(out[0], /^apps\/org\/grafts\/note-task\/client\/components\/Linked\.svelte:2: imports Avatar of person's bindings, a component;/)
    assert.match(out[1], /^apps\/org\/plugins\/person-note\/ts\/src\/app\/index\.ts:1: imports useSeen of person's bindings, a hook;/)
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test("a view handle a feat's bindings re-export from its views is the handle it is there; anything else re-exported stays refused", () => {
  const views = `import { collection, lazy } from '@cella/org-ui'
export const notes = collection('notes', { title: 'Notes', columns: [] })
export const Board = lazy(() => import('../../components/Board.svelte'))
export const views = [notes]
`
  const read = (p) => (p === 'apps/org/feats/note/client/api/views/index.ts' ? views : null)
  const reexported = face('apps/org/feats/note/client/api/index.ts', `export { notes, Board, views as all } from './views/index.ts'\nexport { gone } from './missing.ts'\n`, read)
  assert.deepEqual(Object.fromEntries(reexported), { notes: 'view handle', Board: 'component', all: 'export', gone: 'export' })
  const file = 'apps/org/grafts/note-task/client/api/views/index.ts'
  const these = new Map([['@cella/org-note/bindings', { feat: 'note', face: reexported }]])
  assert.deepEqual(reached(file, `import { notes } from '@cella/org-note/bindings'\n`, these), [])
  assert.match(reached(file, `import { Board } from '@cella/org-note/bindings'\n`, these)[0], /Board of note's bindings, a component/)
})
