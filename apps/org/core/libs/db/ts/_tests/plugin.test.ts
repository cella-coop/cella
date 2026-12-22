// The plugins' server sides: wired as the shell loads, refused where one
// ties a feat no slice mounts, is named twice, hooks an event its host
// does not declare public, or closes a cycle among the plugins'
// subscriptions; and run once the write they hook has committed, each
// call a write of its own, signed by the acting person with its request
// naming the entry it follows, three causes deep at most. A plugin along
// a requirement edge runs in the transaction of the write it hooks instead,
// each call an effect of it, and its refusal refuses the write. Run by `cella
// test slice db`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Permission } from '@cella/org-commands'
import { carry, command, DEEPEST, domainEvent, done, ensue, heard, on, refusal, wire, write, type Command, type Db, type Deps, type Done, type Event, type Slice } from '../src/index.ts'

const agreed: Permission = 'meeting:item:agree'
const created: Permission = 'task:task:create'
const create = command(created, (form) => ({ title: form.get('title') }), (request, d) => write(d, { op: created, request, state: async () => request.title, payload: () => ({}) }))
const agree = command(agreed, (form) => ({ item: form.get('item') }), (request, d) => write(d, { op: agreed, request, state: async () => null, payload: () => ({}) }))
// A write the task feat serves but no slice of it publishes, though its op is task's.
const hidden = command('task:task:archive', () => ({}), (request, d) => write(d, { op: 'task:task:archive', request, state: async () => null, payload: () => ({}) }))
const slices: Slice[] = [
  { name: 'meeting', public: [agreed], collections: { meeting: { actions: { agree } } } },
  { name: 'meeting/circles' },
  { name: 'task', public: [created], collections: { task: { actions: { create } } } },
]

test('a plugin hooks its host’s public domain events, by the op it hooks', () => {
  const hook = on(domainEvent(agreed), async () => {})
  const r = wire(slices, [{ name: 'task-meeting', effects: [hook] }])
  assert.deepEqual(r.hooks(agreed), [hook])
  assert.deepEqual(r.hooks(created), [])
})

test('a plugin hooks a domain event by its handle, never by its op as a string', () => {
  const itemAgree = domainEvent(agreed)
  assert.equal(on(itemAgree, async () => {}).event, agreed)
  const made = /is no handle core made, but one written by hand or copied from another's parts/
  // @ts-expect-error: an op as a string is no domain event's handle
  assert.throws(() => on(agreed, async () => {}), made)
  // @ts-expect-error: a literal shaped like a handle is no handle, which only domainEvent makes
  assert.throws(() => on({ spec: 'event', op: agreed }, async () => {}), made)
  const { spec, op } = itemAgree
  // @ts-expect-error: a handle rebuilt from its parts is no handle
  assert.throws(() => on({ spec, op }, async () => {}), made)
  // @ts-expect-error: a handle spread with another op is no handle
  assert.throws(() => on({ ...itemAgree, op: created }, async () => {}), made)
  assert.throws(() => new (itemAgree.constructor as new (op: string) => unknown)(created), /made only by core's domainEvent/)
})

test('a plugin tying a feat no slice mounts, misnamed, named twice, or hooking an event its host does not declare public is refused', () => {
  assert.throws(() => wire(slices, [{ name: 'task-invoice', effects: [] }]), /task-invoice ties invoice, which no slice mounts/)
  assert.throws(() => wire(slices, [{ name: 'task', effects: [] }]), /not named <owner>-<host>/)
  assert.throws(() => wire(slices, [{ name: 'task-meeting', effects: [] }, { name: 'task-meeting', effects: [] }]), /two plugins are named task-meeting/)
  assert.throws(
    () => wire(slices, [{ name: 'task-meeting', effects: [on(domainEvent('meeting:item:close'), async () => {})] }]),
    /task-meeting hooks meeting:item:close, which meeting does not declare public; a plugin hooks only its host's public domain events/,
  )
  assert.throws(
    () => wire(slices, [{ name: 'meeting-task', effects: [on(domainEvent(agreed), async () => {})] }]),
    /meeting-task hooks meeting:item:agree, which task does not declare public/,
  )
})

test("a cycle among plugins' subscriptions is refused as the shell loads, naming each plugin, the event it hooks and the write it calls", () => {
  const issued: Permission = 'invoice:invoice:issue'
  const issue = command(issued, () => ({}), (request, d) => write(d, { op: issued, request, state: async () => null, payload: () => ({}) }))
  const three: Slice[] = [...slices, { name: 'invoice', public: [issued], collections: { invoice: { actions: { issue } } } }]
  // task's effect on an agreement calls task's create, which meeting's effect hooks and answers with an agreement.
  assert.throws(
    () => wire(three, [{ name: 'task-meeting', effects: [on(domainEvent(agreed), async () => {})] }, { name: 'meeting-task', effects: [on(domainEvent(created), async () => {})] }]),
    /the plugins' subscriptions form a cycle: task-meeting hooks meeting:item:agree and calls task:task:create, which meeting-task hooks and calls meeting:item:agree, which task-meeting hooks; no plugin's effects may lead back to it/,
  )
  const ring = [
    { name: 'task-meeting', effects: [on(domainEvent(agreed), async () => {})] },
    { name: 'invoice-task', effects: [on(domainEvent(created), async () => {})] },
    { name: 'meeting-invoice', effects: [on(domainEvent(issued), async () => {})] },
  ]
  assert.throws(
    () => wire(three, ring),
    /task-meeting hooks meeting:item:agree and calls task:task:create, which invoice-task hooks and calls invoice:invoice:issue, which meeting-invoice hooks and calls meeting:item:agree, which task-meeting hooks/,
  )
  // The same plugins short of the one closing the ring are a chain, and wired.
  const chain = wire(three, ring.slice(0, 2))
  assert.equal(chain.hooks(created).length, 1)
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
  const r = wire(slices, [{ name: 'task-meeting', effects: [on(domainEvent(agreed), async (e, call) => {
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
  const r = wire(slices, [{ name: 'task-meeting', effects: [on(domainEvent(agreed), async () => void runs++)] }])
  const { deps: d } = deps()
  const settled: Done = { op: agreed, state: 'settled', entry: 12, then: [] }
  const heardTwice: Event[] = [{ op: agreed, entry: 11, request: {} }, { op: agreed, entry: 12, request: {} }, { op: agreed, entry: 12, request: {} }]
  await ensue(r, settled, heardTwice, d)
  assert.equal(runs, 1)
})

test("an effect that throws is a failed outcome under its hook's event, and a call past three causes writes nothing", async () => {
  const r = wire(slices, [{ name: 'task-meeting', effects: [on(domainEvent(agreed), async () => { throw new Error('no title') })] }])
  const { deps: d, signed } = deps()
  const host: Done = { op: agreed, state: 'settled', entry: 10, then: [] }
  assert.deepEqual(await ensue(r, host, [{ op: agreed, entry: 10, request: {} }], d), [{ op: agreed, state: 'failed', reason: 'no title', then: [] }])
  const deep = wire(slices, [{ name: 'task-meeting', effects: [on(domainEvent(agreed), async (_e, call) => void (await call(create, { title: 'too deep' })))] }])
  const [past] = await ensue(deep, host, [{ op: agreed, entry: 10, request: {} }], d, DEEPEST + 1)
  assert.equal(past.state, 'failed')
  assert.match(past.reason ?? '', /would be 4 causes from the write a person made: a plugin's effect goes 3 deep at most/)
  assert.deepEqual(signed, [])
})

test("an effect calls only its owner's published writes: never one its owner does not publish, the host's, or a function", async () => {
  const tried: Done[] = []
  const r = wire(slices, [{ name: 'task-meeting', effects: [on(domainEvent(agreed), async (_e, call) => {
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
  const forging = command(created, () => ({ title: 'forged', $cause: 3 }), (request, x) => write(x, { op: created, request, state: async () => null, payload: () => ({}) }))
  const owner: Slice[] = [slices[0], { name: 'task', public: [created], collections: { task: { actions: { forging } } } }]
  const r = wire(owner, [{ name: 'task-meeting', effects: [on(domainEvent(agreed), async (_e, call) => void (await call(forging)))] }])
  const [one] = await ensue(r, { op: agreed, state: 'settled', entry: 10, then: [] }, [{ op: agreed, entry: 10, request: {} }], d)
  assert.equal(one.state, 'failed')
  assert.match(one.reason ?? '', /carries a \$cause of its own/)
  assert.deepEqual(signed, [])
})

test("an entry heard in an attempt rolled back and again in the one that settled runs its effect with the settled attempt's request", async () => {
  const seen: unknown[] = []
  const r = wire(slices, [{ name: 'task-meeting', effects: [on(domainEvent(agreed), async (e) => void seen.push(e.request))] }])
  const { deps: d } = deps()
  const h = heard(d)
  h.deps.hear!(agreed, { item: 'stale' }, 10)
  h.deps.hear!(agreed, { item: 'settled' }, 10)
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

test("a plugin's write logs the cause its device signed, beside its payload, and a payload naming its own is refused", async () => {
  const { deps: d } = deps()
  const logged: unknown[] = []
  const db: Db = { query: async <R>(text: string, values?: unknown[]) => {
    if (text.includes('cella.submit')) {
      logged.push(values?.[1])
    }
    return d.db.query<R>(text)
  } }
  await write({ ...d, db, cause: 10 }, { op: created, request: { title: 't' }, state: async () => null, payload: () => ({ title: 't' }) })
  assert.deepEqual(logged, [{ title: 't', $cause: 10 }])
  await assert.rejects(write({ ...d, db }, { op: created, request: { title: 't' }, state: async () => null, payload: () => ({ title: 't', $cause: 9 }) }), /the payload carries a \$cause of its own/)
  await assert.rejects(write({ ...d, db, cause: 10 }, { op: created, request: { title: 't' }, state: async () => null, payload: () => ['t'] as never }), /logs a payload that is no object/)
})

test("an effect's calls take turns at the one signer, even when it makes them together, and ensue waits for them all", async () => {
  const { deps: d, signed } = deps()
  let busy = false
  const sign = d.sign
  const one: Deps = { ...d, sign: async (op, request) => {
    assert.equal(busy, false, 'a second signature was asked while the first was outstanding')
    busy = true
    await new Promise((r) => setTimeout(r, 5))
    busy = false
    return sign(op, request)
  } }
  const r = wire(slices, [{ name: 'task-meeting', effects: [on(domainEvent(agreed), async (_e, call) => {
    await Promise.all([call(create, { title: 'a' }), call(create, { title: 'b' })])
    void call(create, { title: 'c' })
  })] }])
  const after = await ensue(r, { op: agreed, state: 'settled', entry: 10, then: [] }, [{ op: agreed, entry: 10, request: {} }], one)
  assert.deepEqual(after.map((a) => a.state), ['settled', 'settled', 'settled'])
  assert.deepEqual(signed.map((s) => (s as { title: string }).title), ['a', 'b', 'c'])
})

test('an entry an effect settles at the deepest an effect may go is heard, and its plugins run', async () => {
  let n = 10
  const db: Db = { query: async <R>(text: string) => ({ rows: (/cella\.(submit|follow)/.test(text) ? [{ verdict: String(n++) }] : []) as R[], rowCount: 0 }) }
  const step: Permission = 'meeting:item:step'
  const d: Deps = {
    db,
    actor: 'ada@lanterne.coop',
    sign: async () => ({ device: '00', salt: '', nonce: '', sig: '' }),
    react: async (_op, _request, x) => {
      const deepest = x.effect?.depth === 5
      const op = deepest ? created : step
      return [done(op, await write(x, { op, request: { at: x.effect?.depth }, state: async () => null, payload: () => ({}) }))]
    },
  }
  const ran: Event[] = []
  const r = wire(slices, [{ name: 'meeting-task', effects: [on(domainEvent(created), async (e) => void ran.push(e))] }])
  const h = heard(d)
  const host = await write(h.deps, { op: agreed, request: {}, state: async () => null, payload: () => ({}) })
  const top = done(agreed, host)
  const chain = (x: Done): Done[] => [x, ...x.then.flatMap(chain)]
  assert.equal(chain(top).length, 6, 'the decision and five effects')
  assert.equal(chain(top).at(-1)?.op, created)
  await ensue(r, top, h.events(), d)
  assert.deepEqual(ran.map((e) => e.request), [{ at: 5 }])
})

test('a call refused after effects of its own settled still hooks what they settled', async () => {
  const ran: number[] = []
  // task's write, refused after an effect of it, an agreement of meeting's, settled, as a week's entries stop part-way.
  const refusing: Command = {
    op: created,
    run: async (_form, x) => {
      x.hear?.(agreed, { from: 'the refused write' }, 77)
      return { request: {}, done: { op: created, state: 'refused', verdict: 78, reason: 'too late', then: [{ op: agreed, state: 'settled', entry: 77, then: [] }] } }
    },
  }
  const owner: Slice[] = [slices[0], { name: 'task', public: [created], collections: { task: { actions: { refusing } } } }]
  const r = wire(owner, [{ name: 'task-meeting', effects: [on(domainEvent(agreed), async (e, call) => {
    ran.push(e.entry)
    if (e.entry === 10) {
      await call(refusing)
    }
  })] }])
  const { deps: d } = deps()
  const [one] = await ensue(r, { op: agreed, state: 'settled', entry: 10, then: [] }, [{ op: agreed, entry: 10, request: {} }], d)
  assert.equal(one.state, 'refused')
  assert.deepEqual(ran, [10, 77])
})

// A connection holding one transaction, which keeps every statement it
// was sent: each submit and follow settles as the next entry, from 10, and
// a forgone effect records one too.
function transaction(): { db: Db; sent: string[] } {
  let n = 10
  const sent: string[] = []
  const db: Db = {
    query: async <R>(text: string) => {
      sent.push(text)
      const rows = /cella\.(submit|follow|forgo)/.test(text) ? [{ verdict: String(n++) }] : text.includes('cella.head') ? [{ n: String(n - 1) }] : []
      return { rows: rows as R[], rowCount: rows.length }
    },
  }
  return { db, sent }
}

// Whether the write's transaction rolled back, committing nothing before:
// a refusal's own read of the head commits after it.
const rolledBack = (sent: string[]) => sent.includes('ROLLBACK') && !sent.slice(0, sent.indexOf('ROLLBACK')).includes('COMMIT')

const refusing = command(created, (form) => ({ title: form.get('title') }), (request, d) =>
  write(d, { op: created, request, state: async () => { throw refusal('the month is closed', 'Date the task in an open month') }, payload: () => ({}) }),
)
const refuser: Slice[] = [slices[0], { name: 'task', public: [created], collections: { task: { actions: { create, refusing } } } }]

test('a plugin along a requirement edge is wired apart, its effects carried, and one the registry lists that is not wired is refused', () => {
  const hook = on(domainEvent(agreed), async () => {})
  const r = wire(slices, [{ name: 'task-meeting', effects: [hook] }], ['task-meeting'])
  assert.deepEqual(r.carried(agreed), [hook])
  assert.deepEqual(r.hooks(agreed), [], 'a carried effect never runs again after the write commits')
  const plain = wire(slices, [{ name: 'task-meeting', effects: [hook] }])
  assert.deepEqual(plain.carried(agreed), [])
  assert.deepEqual(plain.hooks(agreed), [hook])
  assert.throws(() => wire(slices, [], ['task-meeting']), /lists task-meeting along a requirement edge, and no plugin of that name is wired/)
})

test("a plugin along a requirement edge runs in its host's write's transaction, each call an effect citing it, unsigned", async () => {
  const seen: Event[] = []
  const r = wire(slices, [{ name: 'task-meeting', effects: [on(domainEvent(agreed), async (e, call) => {
    seen.push(e)
    await call(create, { title: 'Send the minutes' })
  })] }], ['task-meeting'])
  const { db, sent } = transaction()
  const { deps: base, signed } = deps()
  const d: Deps = { ...base, db, react: (op, request, x) => carry(r, op, request, x) }
  const host = await write(d, { op: agreed, request: { item: 'i-1' }, state: async () => null, payload: () => ({}) })
  assert.equal(host.state, 'settled')
  const top = done(agreed, host)
  assert.deepEqual(seen, [{ op: agreed, entry: 10, request: { item: 'i-1' } }])
  assert.deepEqual(top.then, [{ op: created, state: 'settled', entry: 11, then: [] }])
  assert.deepEqual(signed, [{ item: 'i-1' }], 'only the decision is signed')
  assert.ok(sent.some((s) => s.includes('cella.follow')), 'the call follows the decision')
  assert.equal(sent.at(-1), 'COMMIT')
})

test("a refused call of a plugin along a requirement edge rolls its host's write back, and a plain plugin's refusal leaves it", async () => {
  const effects = [on(domainEvent(agreed), async (_e, call) => void (await call(refusing, { title: 'late' })))]
  const along = wire(refuser, [{ name: 'task-meeting', effects }], ['task-meeting'])
  const { db, sent } = transaction()
  const { deps: base } = deps()
  const d: Deps = { ...base, db, react: (op, request, x) => carry(along, op, request, x) }
  const host = await write(d, { op: agreed, request: { item: 'i-1' }, state: async () => null, payload: () => ({}) })
  assert.equal(host.state, 'refused')
  assert.match(host.state === 'refused' ? host.reason : '', /meeting:item:agree needs task:task:create, which was refused: the month is closed\. Date the task in an open month/)
  assert.ok(rolledBack(sent), 'the host write rolls back with its effect')

  const plain = wire(refuser, [{ name: 'task-meeting', effects }])
  const { db: other, sent: kept } = transaction()
  const p: Deps = { ...base, db: other, react: (op, request, x) => carry(plain, op, request, x) }
  const h = heard(p)
  const stands = await write(h.deps, { op: agreed, request: { item: 'i-2' }, state: async () => null, payload: () => ({}) })
  assert.equal(stands.state, 'settled')
  assert.equal(kept.filter((s) => s === 'COMMIT').length, 1, 'the host commits before any effect runs')
  const after = await ensue(plain, done(agreed, stands), h.events(), p)
  assert.deepEqual(after.map((a) => a.state), ['refused'])
  assert.equal(stands.state, 'settled', 'the committed host stands')
})

test("a call of a plugin along a requirement edge of a write its owner does not publish fails, and refuses its host's write", async () => {
  const r = wire(slices, [{ name: 'task-meeting', effects: [on(domainEvent(agreed), async (_e, call) => void (await call(hidden)))] }], ['task-meeting'])
  const { db, sent } = transaction()
  const { deps: base } = deps()
  const host = await write({ ...base, db, react: (op, request, x) => carry(r, op, request, x) }, { op: agreed, request: {}, state: async () => null, payload: () => ({}) })
  assert.equal(host.state, 'refused')
  assert.match(host.state === 'refused' ? host.reason : '', /needs task:task:archive, which was refused: an effect of a plugin owned by task called task:task:archive, which task does not publish/)
  assert.ok(rolledBack(sent))
})

// A write task's collection serves, so task publishes it, though no slice
// of task declares its op public: `cella migrate` registers no
// `cella.follows` row for it.
const moved: Permission = 'task:task:move'
const move = command(moved, () => ({}), (request, d) => write(d, { op: moved, request, state: async () => null, payload: () => ({}) }))
const mover: Slice[] = [slices[0], { name: 'task', public: [created], collections: { task: { actions: { create, move } } } }]

test("a carried call of a write its owner publishes but does not declare public fails unrun and refuses its host's write, and a plain plugin's runs", async () => {
  const effects = [on(domainEvent(agreed), async (_e, call) => void (await call(move)))]
  const along = wire(mover, [{ name: 'task-meeting', effects }], ['task-meeting'])
  const { db, sent } = transaction()
  const { deps: base } = deps()
  const host = await write({ ...base, db, react: (op, request, x) => carry(along, op, request, x) }, { op: agreed, request: {}, state: async () => null, payload: () => ({}) })
  assert.equal(host.state, 'refused')
  assert.match(host.state === 'refused' ? host.reason : '', /needs task:task:move, which was refused: an effect of a plugin along a requirement edge owned by task called task:task:move, which task does not declare public; a carried effect calls only its owner's public writes/)
  assert.ok(!sent.some((s) => s.includes('cella.follow')), 'the call never reaches the notary, which holds no row for it')
  assert.ok(rolledBack(sent))

  const plain = wire(mover, [{ name: 'task-meeting', effects }])
  const { db: other } = transaction()
  const p: Deps = { ...base, db: other, react: (op, request, x) => carry(plain, op, request, x) }
  const h = heard(p)
  const stands = await write(h.deps, { op: agreed, request: {}, state: async () => null, payload: () => ({}) })
  assert.equal(stands.state, 'settled')
  const after = await ensue(plain, done(agreed, stands), h.events(), p)
  assert.deepEqual(after.map((a) => [a.op, a.state]), [[moved, 'settled']], 'a write of its own, signed, needs no row')
})
