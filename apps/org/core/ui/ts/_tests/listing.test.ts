// When an embed's picker reads its records again: never read, it reads
// them; being read, it waits; read, it reads them again from the server
// once they are older than `fresh`, or than `retry` after a failed read,
// so a picker opened later offers a record made since, as the socket
// shows on reopening one. Run by `cella test slice ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh, listing, retry } from '../src/models/listing.ts'

test('a picker reads its records first, waits on a read under way, and reads again past fresh', () => {
  assert.equal(listing(undefined, 0), 'first')
  assert.equal(listing('reading', 0), null)
  assert.equal(listing({ at: 1000, ok: true }, 1000 + fresh), null)
  assert.equal(listing({ at: 1000, ok: true }, 1001 + fresh), 'again')
})

test('after a failed read a picker reads again sooner, past retry', () => {
  assert.equal(listing({ at: 1000, ok: false }, 1000 + retry), null)
  assert.equal(listing({ at: 1000, ok: false }, 1001 + retry), 'again')
  assert.ok(retry < fresh)
})

test('a picker reopened past fresh reads its records from the server again, and offers one made since', async () => {
  const { EmbedState } = await import('../src/hooks/EmbedState.svelte.ts')
  let clock = 0
  let made = [{ ref: 'm-1', label: 'One' }]
  const asked: boolean[] = []
  const state = new EmbedState(
    () => ({}),
    () => ({}),
    {
      resolve: async () => ({ restricted: true }),
      choices: async (_kind, again) => {
        asked.push(again)
        return made
      },
    },
    () => clock,
    true,
  )
  const settled = () => new Promise((r) => setTimeout(r, 0))
  state.choices('motions')
  await settled()
  assert.deepEqual(state.choices('motions'), made)
  // Another session makes a motion; reopened at once, the picker reads
  // nothing, its records fresh.
  made = [...made, { ref: 'm-2', label: 'Two' }]
  clock = fresh
  state.opened('motions')
  await settled()
  assert.deepEqual(asked, [false])
  // Reopened past fresh, it asks the server again, past its cache.
  clock = fresh + 1
  state.opened('motions')
  await settled()
  assert.deepEqual(asked, [false, true])
  assert.deepEqual(state.choices('motions').map((c) => c.ref), ['m-1', 'm-2'])
})
