// The plugins' server sides: wired as the shell loads, refused where one
// ties a feat no slice mounts, is named twice, or hooks an event its host
// does not declare public; and run once the write they hook has committed,
// each call a write of its own, signed by the acting person with its
// request naming the entry it follows, three causes deep at most. Run by
// `cella test slice db`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Permission } from '@cella/org-actions'
import { action, DEEPEST, done, ensue, heard, on, wire, write, type Db, type Deps, type Done, type Event, type Slice } from '../src/index.ts'

const agreed: Permission = 'meeting:item:agree'
const created: Permission = 'task:task:create'
const create = action(created, (form) => ({ title: form.get('title') }), (request, d) => write(d, { op: created, request, state: async () => request.title, payload: () => ({}) }))
const agree = action(agreed, (form) => ({ item: form.get('item') }), (request, d) => write(d, { op: agreed, request, state: async () => null, payload: () => ({}) }))
// A write the task feat serves but no slice of it publishes, though its op is task's.
const hidden = action('task:task:archive', () => ({}), (request, d) => write(d, { op: 'task:task:archive', request, state: async () => null, payload: () => ({}) }))
const slices: Slice[] = [
  { name: 'meeting', public: [agreed], collections: { meeting: { actions: { agree } } } },
  { name: 'meeting/circles' },
  { name: 'task', public: [created], collections: { task: { actions: { create } } } },
]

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


test("an effect runs after the write it hooks, as the acting person, its request naming the entry it follows", async () => {
  const seen: Event[] = []
  const r = wire(slices, [{ name: 'task-meeting', effects: [on(agreed, async (e, call) => {
    seen.push(e)
    await call(create, { title: 'Send the minutes' })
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
  const deep = wire(slices, [{ name: 'task-meeting', effects: [on(agreed, async (_e, call) => void (await call(create, { title: 'too deep' })))] }])
  const [past] = await ensue(deep, host, [{ op: agreed, entry: 10, request: {} }], d, DEEPEST + 1)
  assert.equal(past.state, 'failed')
  assert.match(past.reason ?? '', /would be 4 causes from the write a person made: a plugin's effect goes 3 deep at most/)
  assert.deepEqual(signed, [])
})

test("an effect calls only its owner's published writes: never one its owner does not publish, the host's, or a function", async () => {
  const tried: Done[] = []
  const r = wire(slices, [{ name: 'task-meeting', effects: [on(agreed, async (_e, call) => {
    tried.push(await call(hidden))
    tried.push(await call(agree, { item: 'i-2' }))
    tried.push(await call((() => create) as never))
  })] }])
  const { deps: d, signed } = deps()
  await ensue(r, { op: agreed, state: 'settled', entry: 10, then: [] }, [{ op: agreed, entry: 10, request: {} }], d)
  assert.deepEqual(tried.map((t) => t.state), ['failed', 'failed', 'failed'])
  assert.match(tried[0].reason ?? '', /called task:task:archive, which task does not publish; an effect calls only its owner's published writes/)
  assert.match(tried[1].reason ?? '', /called meeting:item:agree, which task does not publish/)
  assert.match(tried[2].reason ?? '', /called a function, which task does not publish/)
  assert.deepEqual(signed, [], 'nothing is signed')
})

test('a request carrying a $cause of its own is refused before it is signed, and the cause signed is the one the registry names', async () => {
  const { deps: d, signed } = deps()
  await assert.rejects(
    write(d, { op: created, request: { title: 'forged', $cause: 3 }, state: async () => null, payload: () => ({}) }),
    /the request carries a \$cause of its own; only the registry names the entry a write follows/,
  )
  assert.deepEqual(signed, [])
  const forging = action(created, () => ({ title: 'forged', $cause: 3 }), (request, x) => write(x, { op: created, request, state: async () => null, payload: () => ({}) }))
  const owner: Slice[] = [slices[0], { name: 'task', public: [created], collections: { task: { actions: { forging } } } }]
  const r = wire(owner, [{ name: 'task-meeting', effects: [on(agreed, async (_e, call) => void (await call(forging)))] }])
  const [one] = await ensue(r, { op: agreed, state: 'settled', entry: 10, then: [] }, [{ op: agreed, entry: 10, request: {} }], d)
  assert.equal(one.state, 'failed')
  assert.match(one.reason ?? '', /carries a \$cause of its own/)
  assert.deepEqual(signed, [])
})

test("an entry heard in an attempt rolled back and again in the one that settled runs its effect with the settled attempt's request", async () => {
  const seen: unknown[] = []
  const r = wire(slices, [{ name: 'task-meeting', effects: [on(agreed, async (e) => void seen.push(e.request))] }])
  const { deps: d } = deps()
  const h = heard(d)
  const tx = { ...d, effect: { tx: d.db, cause: 10, depth: 1, proof: { device: '00', salt: '', nonce: '', sig: '' } } }
  await h.deps.react!(agreed, { item: 'stale' }, tx)
  await h.deps.react!(agreed, { item: 'settled' }, tx)
  await ensue(r, { op: agreed, state: 'settled', entry: 10, then: [] }, h.events(), d)
  assert.deepEqual(seen, [{ item: 'settled' }])
})

test('a request with a cause that is no plain object, as bytes or a list, is carried under request, never spread', async () => {
  const { deps: d, signed } = deps()
  const bytes = new Uint8Array([1, 2])
  await write({ ...d, cause: 10 }, { op: created, request: bytes, state: async () => null, payload: () => ({}) })
  await write({ ...d, cause: 10 }, { op: created, request: ['a'], state: async () => null, payload: () => ({}) })
  assert.equal(Object.keys(signed[0] as object).sort().join(), '$cause,request')
  assert.equal((signed[0] as { $cause: number }).$cause, 10)
  assert.ok(!('0' in (signed[0] as object)), 'no byte is spread into a key')
  assert.deepEqual(signed[1], { request: ['a'], $cause: 10 })
})

test('a request that is a class instance carrying a $cause of its own is refused before it is signed, with a cause or without', async () => {
  class Forged {
    title = 'forged'
    $cause = 3
  }
  const { deps: d, signed } = deps()
  for (const x of [d, { ...d, cause: 10 }]) {
    await assert.rejects(
      write(x, { op: created, request: new Forged(), state: async () => null, payload: () => ({}) }),
      /the request carries a \$cause of its own/,
    )
  }
  const made = Object.create({ kind: 'proto' }) as Record<string, unknown>
  made.$cause = 4
  await assert.rejects(write(d, { op: created, request: made, state: async () => null, payload: () => ({}) }), /carries a \$cause of its own/)
  assert.deepEqual(signed, [])
})
