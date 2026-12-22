// Leaving a page loses no write: the page's writes are under way from
// the moment each is made until its answer comes, so the page asks
// before it is left only then; a drop and a record's form write are kept
// in this browser's drafts as they leave, under the idempotency key they
// go with, and dropped once their outcome is known; and one a closed tab
// left in flight is posted again under that key as its page mounts, only
// where the card or the record still reads as it was made over, never
// one an open tab kept. A route stands for the server, whose answers the
// test gives when it likes. Run by `cella test slice ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Worker } from 'node:worker_threads'
import type { Answer } from '../src/post.ts'
import type { Route } from '../src/hooks/WriteState.svelte.ts'

// The runes as plain values, and the browser's storage and locks as
// maps: what is tested is what is kept and what is sent.
const state = Object.assign(<T>(v: T) => v, { raw: <T>(v: T) => v })
const stored = new Map<string, string>()
const open = new Set<string>()
const held = new Set<string>()
// The effects a state class makes, run when the test says, as Svelte runs
// one again when what it read changes.
const effects: (() => void)[] = []
Object.assign(globalThis, {
  $state: state,
  $effect: (run: () => void) => void effects.push(run),
  localStorage: {
    get length() {
      return stored.size
    },
    key: (i: number) => [...stored.keys()][i] ?? null,
    getItem: (k: string) => stored.get(k) ?? null,
    setItem: (k: string, v: string) => void stored.set(k, v),
    removeItem: (k: string) => void stored.delete(k),
  },
})
// The process's own locks, one manager every thread shares, kept for the
// tabs below before this thread's are replaced by maps.
const shared = (globalThis.navigator as Navigator | undefined)?.locks
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: {
    locks: {
      query: async () => ({ held: [...open, ...held].map((name) => ({ name })) }),
      // Granted where free, else null, as `ifAvailable` asks.
      request: async (name: string, _how: object, granted: (lock: { name: string } | null) => Promise<unknown>) => {
        if (held.has(name)) {
          return granted(null)
        }
        held.add(name)
        try {
          return await granted({ name })
        } finally {
          held.delete(name)
        }
      },
    },
  },
})
const { MoveState } = await import('../src/hooks/MoveState.svelte.ts')
const { WriteState } = await import('../src/hooks/WriteState.svelte.ts')
const { DragState } = await import('../src/hooks/DragState.svelte.ts')
const { RecordState, stamped } = await import('../src/hooks/RecordState.svelte.ts')
const { keptWrites } = await import('../src/hooks/drafts.svelte.ts')

// Ines, signed in, on no demo copy.
class Signed extends WriteState {
  override get actor() {
    return 'ines'
  }
  override get copy() {
    return ''
  }
}

// A page whose sends each wait for the test to answer them, with the key
// each went with.
function page() {
  const posted: { write: string; fields: [string, string][]; id?: string; key?: string; answer: (a: Answer) => void }[] = []
  const route: Route = {
    form: () => {
      throw new Error('the test posts no form')
    },
    send: (write, fields, id, _collection, key) => {
      const answered = new Promise<Answer>((answer) => posted.push({ write, fields, id, key, answer }))
      return Object.assign(answered, { updates: () => answered })
    },
    prove: () => {
      throw new Error('the test answers with the outcome')
    },
    touched: [],
    after: async () => {},
    again: async () => {},
    pin: () => route,
  }
  const writes = new Signed()
  writes.serve(() => route)
  const moves = new MoveState(writes, new DragState(), () => '/tasks#tasks')
  return { writes, moves, posted }
}

const settled = () => new Promise((r) => setTimeout(r, 0))
const stood = (entry: number): Answer => ({ status: 200, done: { op: 'task:task:move', state: 'settled', entry, then: [] } })
const kept = () => keptWrites('ines', '')

test('a write is under way from the moment it is made until its answer comes', async () => {
  stored.clear()
  const { writes, moves, posted } = page()
  assert.equal(writes.underWay, false)
  const moving = moves.move('t1', 'move', 'state', 'todo', 'doing')
  assert.equal(writes.underWay, true, 'under way as it leaves, before any answer')
  await settled()
  assert.equal(writes.underWay, true, 'under way while it waits for its answer')
  posted[0].answer(stood(7))
  await moving
  assert.equal(writes.underWay, false, 'nothing under way once its answer came')
})

test('a drop is kept as it leaves, under the key it goes with, and dropped once its outcome is known', async () => {
  stored.clear()
  const { moves, posted } = page()
  const moving = moves.move('t1', 'move', 'state', 'todo', 'doing')
  await settled()
  const [one] = kept()
  assert.equal(one.draft.key, posted[0].key, 'kept under the key it went with')
  assert.deepEqual([one.draft.path, one.draft.judge, one.draft.was, one.draft.card], ['/tasks#tasks', 'card', 'todo', { id: 't1', by: 'state', to: 'doing' }])
  posted[0].answer(stood(7))
  await moving
  assert.equal(kept().length, 0, 'dropped once it stood')

  const refusing = moves.move('t2', 'move', 'state', 'todo', 'review')
  await settled()
  posted[1].answer({ status: 422, done: { op: 'task:task:move', state: 'refused', reason: 'a task in review needs a reviewer', then: [] } })
  await refusing
  assert.equal(kept().length, 0, 'dropped once it was refused')

  const losing = moves.move('t3', 'move', 'state', 'todo', 'done')
  await settled()
  posted[2].answer({ status: 504, done: { op: 'task:task:move', state: 'unknown', reason: 'no answer', then: [] } })
  await losing
  assert.equal(kept().length, 1, 'a write with no answer stays kept, as it may have been made')
})

test('a drop a closed tab left in flight is posted again under its first key, never one an open tab kept', async () => {
  stored.clear()
  const before = page()
  void before.moves.move('t1', 'move', 'state', 'todo', 'doing')
  await settled()
  const key = before.posted[0].key
  const [{ draft }] = kept()
  // The tab that made it is open: another page replays nothing of it.
  open.add(`cella:tab:${draft.tab}`)
  const other = page()
  assert.equal((await other.writes.left('/tasks#tasks', 'card')).length, 0, 'an open tab’s write is never replayed by another')
  // Nor does the tab that made it, whether or not the browser holds locks.
  open.clear()
  assert.equal((await before.writes.left('/tasks#tasks', 'card')).length, 0, 'the tab that made it never replays it')
  // Closed: the next page to mount takes it and posts it again.
  open.clear()
  const after = page()
  const left = await after.writes.left('/tasks#tasks', 'card')
  assert.equal(left.length, 1)
  assert.notEqual(left[0].draft.tab, draft.tab, 'taken by the tab that replays it')
  open.add(`cella:tab:${left[0].draft.tab}`)
  assert.equal((await other.writes.left('/tasks#tasks', 'card')).length, 0, 'so no other tab replays it too')
  open.clear()
  const replaying = after.moves.move('t1', left[0].draft.write, 'state', 'todo', 'doing', false, undefined, left[0])
  await settled()
  assert.equal(after.posted.length, 1)
  assert.equal(after.posted[0].key, key, 'posted under the key it first went with, so the server makes it once')
  assert.equal(after.moves.column('t1', 'state', 'todo'), 'doing', 'drawn at once in the column it entered')
  after.posted[0].answer(stood(9))
  await replaying
  assert.equal(kept().length, 0, 'dropped once the replay stood')
})

test('a record’s write is replayed only over the read it was made over, drawn as its page predicts it; over another, dropped with a notice', async () => {
  stored.clear()
  type Member = { status: string }
  let read = [{ at: 'people/ines#membership', item: { status: 'active' } as Member, intends: (action: string, data: Member) => (action === 'withdraw' && data.status === 'active' ? { status: 'exited' } : null) }]
  const { writes, posted } = page()
  const record = new RecordState(
    () => read,
    () => async () => {},
  )
  // Another tab's Withdraw, since closed, kept over the read the page has
  // now.
  const made = page().writes.keep('withdraw', [['reason', 'moving away']], { path: 'people/ines#membership', judge: 'record', was: stamped(read), label: 'Withdraw' })
  const replaying = record.replay(writes)
  await settled()
  await settled()
  assert.equal(posted.length, 1)
  assert.deepEqual([posted[0].write, posted[0].fields, posted[0].key], ['withdraw', [['reason', 'moving away']], made.key])
  assert.deepEqual(record.shown(read[0].at, read[0].item), { status: 'exited' }, 'drawn as its page predicts it')
  assert.equal(record.unconfirmed(read[0].at, read[0].item), true, 'and marked unconfirmed until its read lands')
  posted[0].answer(stood(11))
  await replaying
  assert.equal(kept().length, 0)

  // One kept over a read another's write has moved past is never sent.
  page().writes.keep('withdraw', [['reason', 'moving away']], { path: 'people/ines#membership', judge: 'record', was: stamped(read), label: 'Withdraw' })
  read = [{ ...read[0], item: { status: 'suspended' } }]
  await record.replay(writes)
  assert.equal(posted.length, 1, 'nothing sent')
  assert.equal(kept().length, 0, 'and nothing left kept')
  assert.equal(writes.done?.reason, 'Withdraw was not sent again: the record changed since it was made')
})

test('two boards of one tab mounting at once replay a kept drop once', async () => {
  stored.clear()
  const before = page()
  void before.moves.move('t1', 'move', 'state', 'todo', 'doing')
  await settled()
  const after = page()
  const [a, b] = await Promise.all([after.writes.left('/tasks#tasks', 'card'), after.writes.left('/tasks#tasks', 'card')])
  assert.equal(a.length + b.length, 1, 'one taker, the other finding it taken')
})

test('a board takes only the kept drops of the cards it shows, and one more once its card arrives', async () => {
  stored.clear()
  const before = page()
  void before.moves.move('t9', 'move', 'state', 'todo', 'doing')
  await settled()
  const key = before.posted[0].key
  // The board mounts without the card, as a filter or a page hides it:
  // the drop is not taken, and stays free for any tab.
  const after = page()
  let shown = [{ id: 't1', column: () => 'todo' }]
  effects.length = 0
  after.moves.resume(
    () => shown,
    () => false,
  )
  const resume = effects[0]
  resume()
  await settled()
  await settled()
  assert.equal(after.posted.length, 0, 'nothing sent for a card it does not show')
  assert.equal(held.has(`cella:take:${kept()[0].id}`), false, 'and not taken, so free for any tab')
  // Its rows bring the card: the drop is taken and posted again under
  // its first key.
  shown = [...shown, { id: 't9', column: () => 'todo' }]
  resume()
  await settled()
  await settled()
  assert.equal(after.posted.length, 1, 'replayed once its card is shown')
  assert.equal(after.posted[0].key, key, 'under the key it first went with')
  assert.equal(after.moves.column('t9', 'state', 'todo'), 'doing', 'drawn at once in the column it entered')
  after.posted[0].answer(stood(12))
  await settled()
  await settled()
  assert.equal(kept().length, 0, 'dropped once the replay stood')
})

test('a browser without locks replays no kept write, and leaves it kept', async () => {
  stored.clear()
  const before = page()
  void before.moves.move('t1', 'move', 'state', 'todo', 'doing')
  await settled()
  const mocked = Object.getOwnPropertyDescriptor(globalThis, 'navigator')!
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} })
  try {
    assert.deepEqual(await page().writes.left('/tasks#tasks', 'card'), [], 'none replayed')
  } finally {
    Object.defineProperty(globalThis, 'navigator', mocked)
  }
  assert.equal(kept().length, 1, 'and it stays kept')
})

// A tab, as a thread of its own: its locks are Node's Web Locks, one
// manager for the process that every thread shares, as a browser's tabs
// share one, which it first shows by finding held a lock the test's
// thread holds; and its storage its own, each write reaching the other
// tabs 50 ms late, as a browser's storage reaches its other tabs'
// processes. Seeded with what a closed tab kept, it waits for the word,
// then mounts a board, takes what it may and says how many, and stays
// open, holding its locks.
const tab = `
const { parentPort, workerData } = require('node:worker_threads')
const stored = new Map(workerData.seed)
const sync = new BroadcastChannel('storage')
sync.onmessage = ({ data: [k, v] }) => setTimeout(() => (v === null ? stored.delete(k) : stored.set(k, v)), 0)
const told = (k, v) => setTimeout(() => sync.postMessage([k, v]), 50)
Object.assign(globalThis, {
  $state: Object.assign((v) => v, { raw: (v) => v }),
  $effect: () => {},
  localStorage: {
    get length() { return stored.size },
    key: (i) => [...stored.keys()][i] ?? null,
    getItem: (k) => stored.get(k) ?? null,
    setItem: (k, v) => { stored.set(k, v); told(k, v) },
    removeItem: (k) => { stored.delete(k); told(k, null) },
  },
})
import(workerData.write).then(({ WriteState }) => {
  class Signed extends WriteState {
    get actor() { return 'ines' }
    get copy() { return '' }
  }
  const writes = new Signed()
  parentPort.once('message', async () => parentPort.postMessage((await writes.left('/tasks#tasks', 'card')).length))
  navigator.locks.request(workerData.probe, { ifAvailable: true }, async (lock) => parentPort.postMessage(['ready', lock === null]))
})
`

test('two tabs mounting a board at once replay a drop a closed tab kept once, however late each one’s storage reaches the other', async () => {
  stored.clear()
  page().writes.keep('move', [['state', 'doing']], { path: '/tasks#tasks', judge: 'card', was: 'todo', card: { id: 't1', by: 'state', to: 'doing' }, label: 'Move' })
  const seed = [...stored]
  const write = new URL('../src/hooks/WriteState.svelte.ts', import.meta.url).href
  assert.ok(shared, 'Node holds Web Locks')
  const probe = 'cella:probe'
  let free!: () => void
  void shared.request(probe, () => new Promise<void>((r) => (free = r)))
  const tabs = [0, 1].map(() => new Worker(tab, { eval: true, workerData: { seed, write, probe } }))
  try {
    const said = (w: Worker) => new Promise<unknown>((r, fail) => (w.once('message', r), w.once('error', fail)))
    assert.deepEqual(await Promise.all(tabs.map(said)), [['ready', true], ['ready', true]], 'each tab finds held the lock this thread holds: one manager, as a browser’s')
    free()
    const taken = tabs.map(said)
    for (const w of tabs) {
      w.postMessage('mount')
    }
    const [a, b] = (await Promise.all(taken)) as number[]
    assert.equal(a + b, 1, 'one tab takes it, the other finds it taken')
  } finally {
    await Promise.all(tabs.map((w) => w.terminate()))
  }
})

test('a form’s post carries its key in a field bound as any is, which is no field of its command’s', async () => {
  const { bound, fielded, keyField } = await import('../src/models/bound.ts')
  const entries: [string, string][] = [
    [bound('title', 'h1/write'), 'Unfiled'],
    [bound(keyField, 'h1/write'), '0b9e-key'],
  ]
  assert.deepEqual({ ...fielded(entries, 'h1/write') }, { title: 'Unfiled' })
})
