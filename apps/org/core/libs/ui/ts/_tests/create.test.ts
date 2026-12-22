// A create in New's dialog, through the page's own writes (`WriteState`)
// and the dialog's state (`CreateState`), a route standing for the server
// whose answers the test gives when it likes: Cancel, Escape or a click
// outside closes the dialog with nothing written, a create waiting behind
// another write or its proof not yet signed dropped and never sent; one
// whose post already left settles as any write, its outcome shown and the
// page read again. Run by `cella test slice ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { unsent, type Answer } from '../src/post.ts'
import type { Route } from '../src/hooks/WriteState.svelte.ts'

// The runes as plain values: what is tested is what a close takes back,
// not what draws the dialog.
Object.assign(globalThis, { $state: <T>(v: T) => v, $effect: () => {} })
const { CreateState } = await import('../src/hooks/CreateState.svelte.ts')
const { WriteState } = await import('../src/hooks/WriteState.svelte.ts')

// A page whose first posts and proofs each wait for the test to answer
// them; what it read again after a write is counted.
function page() {
  const posted: ((a: Answer) => void)[] = []
  const proved: ((a: Answer) => void)[] = []
  let read = 0
  const route: Route = {
    form: () => {
      throw new Error('no form here')
    },
    send: () => {
      throw new Error('the form posts its own')
    },
    prove: () => {
      const answered = new Promise<Answer>((answer) => proved.push(answer))
      return Object.assign(answered, { updates: () => answered })
    },
    touched: [],
    after: async () => {
      read++
    },
    again: async () => {},
    pin: () => route,
  }
  const writes = new WriteState()
  writes.serve(() => route)
  const create = new CreateState()
  create.show()
  // A create form's submit: its first post waits for the test's answer.
  const submit = (wait: Promise<void> = Promise.resolve()) => {
    const withdrawn = create.since()
    return writes.shown(
      wait.then(() =>
        writes.post(() => new Promise<Answer>((answer) => posted.push(answer)), route, withdrawn),
      ),
    )
  }
  return { writes, create, submit, posted, proved, read: () => read }
}

const settled = () => new Promise((r) => setTimeout(r, 0))
const ask = { sign: { run: 'r1', op: 'task:task:create', request: {}, scope: 's', actor: 'a', device: 'd' } }

test('a create waiting behind another write when Cancel closes the dialog is never sent', async () => {
  const { writes, create, submit, posted, read } = page()
  let ahead!: () => void
  const answer = submit(new Promise((go) => (ahead = go)))
  create.close()
  ahead()
  const a = await answer
  assert.equal(posted.length, 0, 'nothing was posted')
  assert.ok(unsent(a))
  assert.equal(writes.done, null, 'no outcome is shown')
  assert.equal(read(), 0)
})

test('a create whose proof is not yet signed when the dialog closes is never signed or proved', async () => {
  const { writes, create, submit, posted, proved, read } = page()
  const answer = submit()
  await settled()
  assert.equal(posted.length, 1)
  // Escape or a click outside: the dialog's own close event.
  create.closed()
  posted[0](ask)
  const a = await answer
  assert.equal(proved.length, 0, 'no proof was sent')
  assert.ok(unsent(a))
  assert.equal(writes.done, null)
  assert.equal(read(), 0)
})

test('a create whose post left before the close settles as any write', async () => {
  const { writes, create, submit, posted, read } = page()
  const answer = submit()
  await settled()
  create.close()
  posted[0]({ status: 200, done: { op: 'task:task:create', state: 'settled', entry: 7, then: [] } })
  const a = await answer
  assert.ok(!unsent(a))
  assert.equal(writes.done?.entry, 7, 'its outcome is shown')
  assert.equal(read(), 1, 'the page reads again with it')
})

test('a create made after the dialog opens again is not taken back by an earlier close', async () => {
  const { writes, create, submit, posted } = page()
  create.close()
  create.show()
  const answer = submit()
  await settled()
  assert.equal(posted.length, 1)
  posted[0]({ status: 200, done: { op: 'task:task:create', state: 'settled', entry: 8, then: [] } })
  await answer
  assert.equal(writes.done?.entry, 8)
})
