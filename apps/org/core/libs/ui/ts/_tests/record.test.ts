// A record's writes as its page predicts them, part by part
// (`RecordState`): a write is predicted by the part whose page predicts
// it, an extension's over its own data; a write no part predicts, made
// while a part's chain holds, is sent only once the writes before it
// stood, and never where one did not or one was lost on the way; made
// again once the chain is done, it is sent at once and the reason kept
// for it is dropped; another record's address holds nothing of this one;
// a predicted write is dated by the scope's day its part was read on,
// and given its form's fields by their own names;
// a write that stood is drawn as it left the record until the record is
// read again, and one that did not as the record before it where a
// write that stood earlier left it, else, never the read it was made on,
// as it intended until the record, read again at once, lands; and the
// record is drawn as read only while no write is under way and none has
// left it unread again (`asRead`).
// Run by `cella test slice ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { failed, lost, took, type Answer } from '../src/post.ts'
import { written } from '../src/models/intent.ts'
import { bound, fielded } from '../src/models/bound.ts'

// The runes as plain values: the chain is what is tested, not what draws it.
Object.assign(globalThis, { $state: Object.assign(<T>(v: T) => v, { raw: <T>(v: T) => v }) })
const { RecordState } = await import('../src/hooks/RecordState.svelte.ts')

type Member = { status: string }
const stood: Answer = { status: 200, done: { state: 'settled' } } as Answer
const refused = (reason: string): Answer => failed(409, reason, 'refused')

// A person's page, its owner predicting nothing and membership, its
// extension, predicting Withdraw over its own data.
function page(at = 'people/ines') {
  const parts = [
    { at, item: { name: 'Ines' }, intends: () => null },
    {
      at: `${at}#membership`,
      item: { status: 'active' } as Member,
      intends: (action: string, data: Member) => (action === 'withdraw' && data.status === 'active' ? { status: 'exited' } : null),
    },
  ]
  // Each read again the record asks, answered when the test likes.
  const reads: (() => void)[] = []
  const again = () => new Promise<void>((done) => reads.push(done))
  return { parts, reads, record: new RecordState(() => parts, () => again) }
}

// A post the test answers when it likes, and whether it was sent.
function post() {
  let answer: (a: Answer) => void = () => {}
  const p = { sent: false, answer: (a: Answer) => answer(a), run: () => ((p.sent = true), new Promise<Answer>((done) => (answer = done))) }
  return p
}

// A predicted write made as `Form` makes one: its intent started, its
// post guarded by the chain, its answer settling the intent and the chain.
function predict(record: InstanceType<typeof RecordState>, action: string) {
  const p = record.intends(action, 'ines@example')
  assert.ok(p, `${action} is predicted`)
  const n = p.intent.intent.start(p.value)
  const wire = post()
  const done = p.posting(wire.run)().then(async (a) => {
    p.intent.intent.settle(n, took(a) ? null : 'refused')
    await p.finish(a)
    return a
  })
  return { value: p.value, wire, done }
}

// An unpredicted write made as `Form` makes one: behind the chain where it
// holds, else at once.
function unpredicted(record: InstanceType<typeof RecordState>, action: string) {
  const behind = record.after(action)
  const wire = post()
  const done = (behind ? behind.posting(wire.run)() : wire.run()).then(async (a) => {
    await behind?.finish(a)
    return a
  })
  return { behind, wire, done }
}

const tick = () => new Promise((done) => setTimeout(done, 0))

test("an extension's write is predicted over its own data, the owner's untouched", async () => {
  const { parts, record } = page()
  const w = predict(record, 'withdraw')
  assert.deepEqual(w.value, { status: 'exited' })
  assert.deepEqual(record.shown(parts[1].at, parts[1].item), { status: 'exited' }, 'membership is drawn intended')
  assert.equal(record.shown(parts[0].at, parts[0].item), parts[0].item, "the person is drawn as read")
  assert.ok(record.writing(), 'a part of the record is writing')
  assert.equal(record.intends('rename', 'ines@example'), null, 'a write no part predicts')
  await tick()
  w.wire.answer(stood)
  await w.done
  assert.equal(record.writing(), false)
})

test('an unpredicted write waits behind a predicted one, and stays in the chain while it flies after the prediction settled', async () => {
  const { record } = page()
  const w = predict(record, 'withdraw')
  const erase = unpredicted(record, 'erase')
  assert.ok(erase.behind, 'Erase joins the chain')
  await tick()
  assert.equal(w.wire.sent, true)
  assert.equal(erase.wire.sent, false, 'Erase waits behind Withdraw')
  w.wire.answer(stood)
  await w.done
  await tick()
  assert.equal(erase.wire.sent, true, 'sent once Withdraw stood')
  assert.equal(record.writing(), false, 'the prediction has settled')
  const again = unpredicted(record, 'note')
  assert.ok(again.behind, 'a write made while Erase flies still waits on the chain')
  await tick()
  assert.equal(again.wire.sent, false)
  erase.wire.answer(stood)
  await erase.done
  await tick()
  assert.equal(again.wire.sent, true)
  again.wire.answer(stood)
  await again.done
})

test('refused, a predicted write takes the unpredicted one behind it with it, never sent', async () => {
  const { record } = page()
  const w = predict(record, 'withdraw')
  const erase = unpredicted(record, 'erase')
  await tick()
  w.wire.answer(refused('the membership is not yours to end'))
  await w.done
  const a = await erase.done
  assert.equal(erase.wire.sent, false, 'Erase never left')
  assert.match(String((a as { done?: { reason?: string } }).done?.reason ?? ''), /not yours to end/)
  assert.equal(record.refused('withdraw'), 'the membership is not yours to end', "Withdraw's form says why")
})

test("an unpredicted write's reason is dropped when it is made again with the chain done, and sent at once", async () => {
  const { record } = page()
  const w = predict(record, 'withdraw')
  const erase = unpredicted(record, 'erase')
  await tick()
  w.wire.answer(stood)
  await w.done
  await tick()
  erase.wire.answer(refused('the erasure is not of all the data'))
  await erase.done
  assert.equal(record.refused('erase'), 'the erasure is not of all the data')
  const retry = unpredicted(record, 'erase')
  assert.equal(retry.behind, null, 'the chain is done: sent as any write')
  assert.equal(record.refused('erase'), null, 'the reason kept for it is dropped')
  assert.equal(retry.wire.sent, true)
  retry.wire.answer(stood)
  await retry.done
})

test('after a predicted write lost on the way, an unpredicted one is never sent', async () => {
  const { record } = page()
  const p = record.intends('withdraw', 'ines@example')!
  const n = p.intent.intent.start(p.value)
  const lost = p.posting(() => Promise.reject(new Error('the connection dropped')))
  await assert.rejects(lost())
  p.intent.intent.settle(n, 'lost')
  const erase = unpredicted(record, 'erase')
  assert.ok(erase.behind, 'the chain still holds after a lost write')
  await erase.done
  assert.equal(erase.wire.sent, false, 'nothing more is sent until a reload')
})

test("another record's address holds nothing of this one's writes", async () => {
  const one = page('people/ines')
  const w = predict(one.record, 'withdraw')
  const other = page('people/sam')
  assert.equal(other.record.writing(), false)
  assert.equal(other.record.after('erase'), null)
  await tick()
  w.wire.answer(stood)
  await w.done
})

test("a predicted write is dated by the scope's day the part was read on, the browser's only where the read gives none", () => {
  const dated: string[] = []
  const parts = [{ at: 'bills/b-1', item: {}, day: '2026-10-24', intends: (_a: string, d: object, by: { day: string }) => (dated.push(by.day), d) }]
  new RecordState(() => parts, () => async () => {}).intends('approve', 'ines@example')
  const bare = [{ at: 'bills/b-2', item: {}, intends: (_a: string, d: object, by: { day: string }) => (dated.push(by.day), d) }]
  new RecordState(() => bare, () => async () => {}).intends('approve', 'ines@example')
  assert.equal(dated[0], '2026-10-24')
  assert.match(dated[1], /^\d{4}-\d{2}-\d{2}$/)
})

test("a predicted write is given its form's fields by the names its command reads, a field given several times its texts in order", () => {
  const given: Record<string, string | string[]>[] = []
  const parts = [{ at: 'projects/p-1', item: {}, intends: (_a: string, d: object, by: { fields: Record<string, string | string[]> }) => (given.push(by.fields), d) }]
  const form = 'abc123/write'
  const posted = new FormData()
  posted.append(bound('amount', form), '52 000,50')
  posted.append(bound('n_1', form), '2')
  posted.append(bound('row', form), 'a')
  posted.append(bound('row', form), 'b')
  posted.append(bound('scan', form), new Blob(['x']))
  posted.append(bound('other', 'zzz/write'), 'not this form')
  posted.append('key', 'unbound')
  new RecordState(() => parts, () => async () => {}).intends('budget', 'ines@example', fielded(posted, form))
  new RecordState(() => parts, () => async () => {}).intends('archive', 'ines@example')
  assert.deepEqual(given.map((g) => ({ ...g })), [{ amount: '52 000,50', n_1: '2', row: ['a', 'b'] }, {}])
})

test('a write that stood is drawn as it left the record until the record is read again, never the read before it', async () => {
  const { parts, record } = page()
  const read = parts[1].item
  const w = predict(record, 'withdraw')
  await tick()
  w.wire.answer(stood)
  await w.done
  assert.equal(record.writing(), false, 'the write has ended')
  assert.deepEqual(record.shown(parts[1].at, read), { status: 'exited' }, 'still the read it was made on: drawn as the write left it')
  const again = { status: 'exited', since: '2026-10-24' }
  parts[1].item = again as Member
  assert.equal(record.shown(parts[1].at, again), again, 'read again: drawn as read')
})

test('a predicted part is unconfirmed while its write flies and after it stood, until the read it brings lands', async () => {
  const { parts, record } = page()
  const read = parts[1].item
  assert.equal(record.unconfirmed(parts[1].at, read), false, 'no write made: as read')
  const w = predict(record, 'withdraw')
  assert.equal(record.unconfirmed(parts[1].at, read), true, 'its write flies: unconfirmed')
  assert.equal(record.unconfirmed(parts[0].at, parts[0].item), false, "the owner's part, which no write predicts, as read")
  await tick()
  w.wire.answer(stood)
  await w.done
  assert.equal(record.writing(), false, 'the write has ended')
  assert.equal(record.unconfirmed(parts[1].at, read), true, 'stood, yet still the read it was made on: unconfirmed')
  assert.equal(record.stood(parts[1].at), true, 'and it stood')
  const again = { status: 'exited', since: '2026-10-24' } as Member
  parts[1].item = again
  assert.equal(record.unconfirmed(parts[1].at, again), false, 'read again: confirmed')
})

test('a refused part is unconfirmed until the record is read again, and then neither confirmed as stood nor drawn as predicted', async () => {
  const { parts, reads, record } = page()
  const read = parts[1].item
  const w = predict(record, 'withdraw')
  await tick()
  w.wire.answer(refused('not a member'))
  await w.done
  assert.equal(record.unconfirmed(parts[1].at, read), true, 'drawn as it intended until the record is read again')
  assert.equal(record.stood(parts[1].at), false, 'it did not stand')
  reads[0]()
  await tick()
  assert.equal(record.unconfirmed(parts[1].at, read), false, 'the same read again, drawn as read')
  assert.equal(record.stood(parts[1].at), false, 'still not stood, so no Saved is said')
})

test('a write refused while a newer read is on its way never draws the read it was made on: what it intended until the newer read lands', async () => {
  const { parts, reads, record } = page()
  const read = parts[1].item
  const w = predict(record, 'withdraw')
  await tick()
  w.wire.answer(refused('already withdrawn by another'))
  await w.done
  assert.equal(record.writing(), false, 'the write has ended')
  assert.equal(record.refused('withdraw'), 'already withdrawn by another', "Withdraw's form says why")
  assert.deepEqual(record.shown(parts[1].at, read), { status: 'exited' }, 'what it intended, never the read it was made on')
  assert.equal(reads.length, 1, 'the record is read again at once')
  // Another's write, read again: the log's last word, drawn as it is.
  const newer = { status: 'exited', since: '2026-10-24' } as Member
  parts[1].item = newer
  assert.equal(record.shown(parts[1].at, newer), newer, 'the newer read, as read')
  reads[0]()
  await tick()
  assert.equal(record.shown(parts[1].at, newer), newer, 'still the newer read once the read again ends')
})

test('a write refused where no one wrote since is drawn as the read it was made on once the record is read again', async () => {
  const { parts, reads, record } = page()
  const read = parts[1].item
  const w = predict(record, 'withdraw')
  await tick()
  w.wire.answer(refused('not a member'))
  await w.done
  assert.deepEqual(record.shown(parts[1].at, read), { status: 'exited' }, 'what it intended until the record is read again')
  assert.equal(reads.length, 1, 'the record is read again at once')
  // The read again finds the record as it was, the same read.
  reads[0]()
  await tick()
  assert.equal(record.shown(parts[1].at, read), read, 'the record as read, the prediction rolled back')
  assert.equal(record.refused('withdraw'), 'not a member', 'and its form still says why')
})

test('a write refused whose read again fails is drawn as it intended, never the read it was made on, until a read lands', async () => {
  const { parts } = page()
  const read = parts[1].item
  // The first read again fails, the next lands.
  const reads: ('failed' | 'landed')[] = []
  const record = new RecordState(
    () => parts,
    () => () => (reads.push(reads.length === 0 ? 'failed' : 'landed'), reads.length === 1 ? Promise.reject(new Error('offline')) : Promise.resolve()),
  )
  const w = predict(record, 'withdraw')
  await tick()
  w.wire.answer(refused('not a member'))
  await w.done
  await tick()
  assert.deepEqual(reads, ['failed'], 'read again at once, and it failed')
  assert.deepEqual(record.shown(parts[1].at, read), { status: 'exited' }, 'a failed read again draws what it intended, never the read it was made on')
  await new Promise((done) => setTimeout(done, 1100))
  assert.deepEqual(reads, ['failed', 'landed'], 'read again a second later')
  assert.equal(record.shown(parts[1].at, read), read, 'once a read lands, the record as read')
})

test('a write refused once the page has moved to another record reads again the record it was made on', async () => {
  const { parts } = page()
  // The page's read, which a jump moves to the next record; `again`
  // binds the record read now, as the record route binds its query.
  let shown = 'ada'
  const reread: string[] = []
  const record = new RecordState(
    () => parts,
    () => {
      const at = shown
      return async () => {
        reread.push(at)
      }
    },
  )
  const w = predict(record, 'withdraw')
  await tick()
  // A jump to another record while the write flies.
  shown = 'bo'
  w.wire.answer(refused('not a member'))
  await w.done
  await tick()
  assert.deepEqual(reread, ['ada'], 'the record the write was made on is read again, not the one shown now')
})

test('a write refused after one that stood, before the record is read again, returns the record to what the first left', async () => {
  const { parts, record } = page()
  const read = parts[1].item
  // Withdraw, then Rejoin, both predicted over membership's own data.
  parts[1].intends = (action: string, data: Member) =>
    action === 'withdraw' && data.status === 'active' ? { status: 'exited' } : action === 'rejoin' && data.status === 'exited' ? { status: 'active' } : null
  const w = predict(record, 'withdraw')
  await tick()
  w.wire.answer(stood)
  await w.done
  const r = predict(record, 'rejoin')
  assert.deepEqual(r.value, { status: 'active' }, 'predicted from what Withdraw left')
  await tick()
  r.wire.answer(refused('not now'))
  await r.done
  assert.deepEqual(record.shown(parts[1].at, read), { status: 'exited' }, 'what Withdraw left, never the read before it')
})

// A predicted write made as the kit's write path makes one (`written`):
// one write per element at a time, a newer one waiting for the one in
// flight, its post guarded by the chain.
function write(record: InstanceType<typeof RecordState>, action: string) {
  const p = record.intends(action, 'ines@example')
  assert.ok(p, `${action} is predicted`)
  const wire = post()
  const done = written(p.intent.intent, p.value, p.posting(wire.run), (a: Answer) => (took(a) ? null : 'refused'), () => lost(), () => lost(), () => false).then(async ({ answer }) => {
    await p.finish(answer)
    return answer
  })
  return { value: p.value, wire, done }
}

// Withdraw, then Rejoin, both predicted over membership's own data.
const rejoining = (parts: ReturnType<typeof page>['parts']) => {
  parts[1].intends = (action: string, data: Member) =>
    action === 'withdraw' && data.status === 'active' ? { status: 'exited' } : action === 'rejoin' && data.status === 'exited' ? { status: 'active' } : null
}

test('through the write path: a write refused after one that stood, before the record is read again, returns to what the first left', async () => {
  const { parts, record } = page()
  rejoining(parts)
  const read = parts[1].item
  const w = write(record, 'withdraw')
  await tick()
  w.wire.answer(stood)
  await w.done
  const r = write(record, 'rejoin')
  await tick()
  r.wire.answer(refused('not now'))
  await r.done
  assert.deepEqual(record.shown(parts[1].at, read), { status: 'exited' }, 'what Withdraw left, never the read before it')
})

test('through the write path: a read that came while writes flew is drawn once they end, whatever they predicted', async () => {
  const { parts, record } = page()
  rejoining(parts)
  const w = write(record, 'withdraw')
  await tick()
  // The record read again while Withdraw flies: the server's, newer.
  const fresh = { status: 'exited', since: '2026-10-24' } as Member
  parts[1].item = fresh
  const r = write(record, 'rejoin')
  assert.deepEqual(r.value, { status: 'active' }, 'predicted from what Withdraw intends')
  w.wire.answer(stood)
  await w.done
  await tick()
  await tick()
  r.wire.answer(refused('not now'))
  await r.done
  assert.equal(record.writing(), false)
  assert.equal(record.shown(parts[1].at, fresh), fresh, 'the read that came meanwhile, never a prediction over it')
})

test('the record is drawn as read while no write is under way and none has left it unread again, which a verdict judged as read holds of alone', async () => {
  const { parts, record } = page()
  assert.equal(record.asRead(), true, 'nothing written: as read')
  const w = predict(record, 'withdraw')
  assert.equal(record.asRead(), false, 'a write under way: the record drawn is the one it intends')
  await tick()
  w.wire.answer(stood)
  await w.done
  assert.equal(record.asRead(), false, 'ended, its read not yet come: drawn as the write left it')
  parts[1].item = { status: 'exited' }
  assert.equal(record.asRead(), true, 'read again: as read')
})

test("a field named as an object's own property is a field like any other", () => {
  const form = 'abc123/write'
  const posted = new FormData()
  posted.append(bound('__proto__', form), 'p')
  posted.append(bound('constructor', form), 'c')
  posted.append(bound('toString', form), 't')
  posted.append(bound('toString', form), 'u')
  const got = fielded(posted, form)
  assert.equal(Object.getPrototypeOf(got), null)
  assert.deepEqual(Object.keys(got), ['__proto__', 'constructor', 'toString'])
  assert.equal(got['__proto__'], 'p')
  assert.equal(got.constructor, 'c')
  assert.deepEqual(got.toString, ['t', 'u'])
})
