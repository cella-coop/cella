// A settings form's save queue itself (`SettingsState`), through the
// page's own writes (`WriteState`), a route standing for the server whose
// answers the test gives when it likes: a setting turned back while its
// save flies is sent again once that save stands; a save lost on the way
// leaves its field saying so, and nothing more of its write is sent until
// the page is loaded again; edits waiting when the page moves on to
// another record are dropped, never sent there. Run by `cella test slice
// ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lost, type Answer } from '../src/post.ts'
import type { Route } from '../src/hooks/WriteState.svelte.ts'
import type { Setting } from '../src/models/settings.ts'

// The runes as plain values: the queue is what is tested, not what draws it.
Object.assign(globalThis, { $state: <T>(v: T) => v })
const { SettingsState } = await import('../src/hooks/SettingsState.svelte.ts')
const { WriteState } = await import('../src/hooks/WriteState.svelte.ts')

const where = globalThis as unknown as { location: { pathname: string } }

// A page on `/settings`, its one setting `theme` saved by its own write:
// each post waits for the test to answer it; one that stood is the value
// in force once the page reads again, as the route's `after` reads it.
function page() {
  where.location = { pathname: '/settings' }
  const settings: Setting[] = [{ name: 'theme', label: 'Theme', value: 'system', write: 'theme' }]
  const sent: { fields: [string, string][]; answer: (a: Answer) => void }[] = []
  const route: Route = {
    form: () => {
      throw new Error('no form here')
    },
    send: (_write, fields) => {
      const answered = new Promise<Answer>((answer) => sent.push({ fields, answer }))
      return Object.assign(answered, { updates: () => answered })
    },
    prove: () => {
      throw new Error('nothing is signed here')
    },
    touched: [],
    after: async () => {
      const last = sent.at(-1)!.fields
      for (const [name, value] of last) settings.find((s) => s.name === name)!.value = value
    },
    again: async () => {},
    pin: () => route,
  }
  const writes = new WriteState()
  writes.serve(() => route)
  const state = new SettingsState(
    () => settings,
    () => null,
    writes,
  )
  const theme = settings[0]
  const set = (value: string) => {
    state.type(theme, value)
    state.commit(theme)
  }
  return { state, theme, sent, set }
}

const settled = () => new Promise((r) => setTimeout(r, 0))

test('a setting turned back while its save flies is sent again once that save stands', async () => {
  const { state, theme, sent, set } = page()
  set('dark')
  await settled()
  assert.deepEqual(
    sent.map((s) => s.fields),
    [[['theme', 'dark']]],
  )
  // Back to the value in force while `dark` flies: nothing is sent yet.
  set('system')
  await settled()
  assert.equal(sent.length, 1)
  assert.equal(state.value(theme), 'system')
  sent[0].answer({ status: 200 })
  await settled()
  assert.equal(theme.value, 'dark', 'the first save stood')
  assert.deepEqual(
    sent.map((s) => s.fields),
    [[['theme', 'dark']], [['theme', 'system']]],
    'the later value is sent after it',
  )
  sent[1].answer({ status: 200 })
  await settled()
  assert.equal(theme.value, 'system')
  assert.equal(state.marks.theme?.state, 'saved')
})

test('a save lost on the way says so, and its setting takes no more writes until the page is loaded again', async () => {
  const { state, theme, sent, set } = page()
  set('dark')
  await settled()
  // An edit made while it flies waits on it.
  set('light')
  await settled()
  sent[0].answer(lost())
  await settled()
  assert.equal(sent.length, 1, 'the edit made meanwhile is never sent')
  assert.equal(state.marks.theme?.state, 'refused')
  assert.match(state.marks.theme?.reason ?? '', /reload the page/)
  assert.equal(state.value(theme), 'system', 'the field shows the value last confirmed')
  // A commit after it is refused as it was, still sending nothing.
  set('dark')
  await settled()
  assert.equal(sent.length, 1)
  assert.equal(state.marks.theme?.state, 'refused')
  assert.match(state.marks.theme?.reason ?? '', /reload the page/)
  assert.equal(state.value(theme), 'system')
})

test('an edit waiting on a save when the page moves on is dropped, never sent to the record now open', async () => {
  const { state, theme, sent, set } = page()
  set('dark')
  await settled()
  set('light')
  await settled()
  where.location = { pathname: '/settings/other' }
  sent[0].answer({ status: 200 })
  await settled()
  assert.equal(sent.length, 1, 'the waiting edit is not sent')
  assert.equal(state.typed.theme, undefined, 'its field is the page’s again')
  assert.equal(state.marks.theme, undefined)
  assert.equal(state.value(theme), 'dark')
})
