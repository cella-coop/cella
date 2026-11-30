// The plugins' server sides: wired as the shell loads, refused where one
// ties a feat no slice mounts, is named twice, or hooks an event its host
// does not declare public; and run once the write they hook has committed,
// each call a write of its own, signed by the acting person with its
// request naming the entry it follows, three causes deep at most. Run by
// `cella test slice db`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Permission } from '@cella/org-actions'
import { DEEPEST, done, ensue, heard, on, wire, write, type Db, type Deps, type Done, type Event, type Slice } from '../src/index.ts'

const agreed: Permission = 'meeting:item:agree'
const created: Permission = 'task:task:create'
const slices: Slice[] = [{ name: 'meeting', public: [agreed] }, { name: 'meeting/circles' }, { name: 'task', public: [created] }]

test('a plugin hooks its host’s public domain events, by the op it hooks', () => {
  const hook = on(agreed, async () => {})
  const r = wire(slices, [{ name: 'task-meeting', effects: [hook] }])
  assert.deepEqual(r.hooks(agreed), [hook])
  assert.deepEqual(r.hooks(created), [])
})

test('a plugin tying a feat no slice mounts, misnamed, named twice, or hooking an event its host does not declare public is refused', () => {
  assert.throws(() => wire(slices, [{ name: 'task-invoice', effects: [] }]), /task-invoice ties invoice, which no slice mounts/)
  assert.throws(() => wire(slices, [{ name: 'task', effects: [] }]), /not named <owner>-<host>/)
  assert.throws(() => wire(slices, [{ name: 'task-meeting', effects: [] }, { name: 'task-meeting', effects: [] }]), /two plugins are named task-meeting/)
  assert.throws(
    () => wire(slices, [{ name: 'task-meeting', effects: [on('meeting:item:close', async () => {})] }]),
    /task-meeting hooks meeting:item:close, which meeting does not declare public; a plugin hooks only its host's public domain events/,
  )
  assert.throws(
    () => wire(slices, [{ name: 'meeting-task', effects: [on(agreed, async () => {})] }]),
    /meeting-task hooks meeting:item:agree, which task does not declare public/,
  )
})

// A connection that settles every write as the next entry, from 10, and
// keeps what each signed request asked.
function deps(): { deps: Deps; signed: unknown[] } {
  let n = 10
  const signed: unknown[] = []
  const db: Db = {
    query: async <R>(text: string) => ({ rows: (text.includes('cella.submit') ? [{ verdict: String(n++) }] : []) as R[], rowCount: 0 }),
  }
  return {
    deps: { db, actor: 'ada@lanterne.coop', sign: async (_op, request) => (signed.push(request), { device: '00', salt: '', nonce: '', sig: '' }) },
    signed,
  }
}

const create = (d: Deps, title: string) => write(d, { op: created, request: { title }, state: async () => title, payload: () => ({}) })

test("an effect runs after the write it hooks, as the acting person, its request naming the entry it follows", async () => {
  const seen: Event[] = []
  const r = wire(slices, [{ name: 'task-meeting', effects: [on(agreed, async (e, call) => {
    seen.push(e)
    await call(created, (d) => create(d, 'Send the minutes'))
  })] }])
  const { deps: d, signed } = deps()
  const h = heard(d)
  const host = await write(h.deps, { op: agreed, request: { item: 'i-1' }, state: async () => null, payload: () => ({}) })
  assert.equal(host.state, 'settled')
  assert.deepEqual(seen, [], 'nothing runs inside the write')
  const after = await ensue(r, done(agreed, host), h.events(), d)
  assert.deepEqual(seen, [{ op: agreed, entry: 10, request: { item: 'i-1' } }])
  assert.deepEqual(after, [{ op: created, state: 'settled', entry: 11, then: [] }])
  assert.deepEqual(signed, [{ item: 'i-1' }, { $cause: 10, title: 'Send the minutes' }])
})

test('an entry heard but never settled, as an attempt run again, runs no effect, and one heard twice runs once', async () => {
  let runs = 0
  const r = wire(slices, [{ name: 'task-meeting', effects: [on(agreed, async () => void runs++)] }])
  const { deps: d } = deps()
  const settled: Done = { op: agreed, state: 'settled', entry: 12, then: [] }
  const heardTwice: Event[] = [{ op: agreed, entry: 11, request: {} }, { op: agreed, entry: 12, request: {} }, { op: agreed, entry: 12, request: {} }]
  await ensue(r, settled, heardTwice, d)
  assert.equal(runs, 1)
})

test("an effect that throws is a failed outcome under its hook's event, and a call past three causes writes nothing", async () => {
  const r = wire(slices, [{ name: 'task-meeting', effects: [on(agreed, async () => { throw new Error('no title') })] }])
  const { deps: d, signed } = deps()
  const host: Done = { op: agreed, state: 'settled', entry: 10, then: [] }
  assert.deepEqual(await ensue(r, host, [{ op: agreed, entry: 10, request: {} }], d), [{ op: agreed, state: 'failed', reason: 'no title', then: [] }])
  const deep = wire(slices, [{ name: 'task-meeting', effects: [on(agreed, async (_e, call) => void (await call(created, (x) => create(x, 'too deep'))))] }])
  const [past] = await ensue(deep, host, [{ op: agreed, entry: 10, request: {} }], d, DEEPEST + 1)
  assert.equal(past.state, 'failed')
  assert.match(past.reason ?? '', /would be 4 causes from the write a person made: a plugin's effect goes 3 deep at most/)
  assert.deepEqual(signed, [])
})
