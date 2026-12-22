// A write's intent on its element, as immediate intent paces it: the
// intended value at once, pending only past 100 ms and moving only past
// 400 ms, never under reduced motion. Run by `cella test slice ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BUSY, Intent, MOTION, busy, moving, retried, written, type Clock, type Phase, type Shown } from '../src/models/intent.ts'
import { editValue, intended, spoken, type Edit, type Prop } from '../src/models/view.ts'
import { pending, saying } from '../src/attachments/pending.ts'

// A clock a test moves by hand.
function fake() {
  let now = 0
  let next = 0
  const due = new Map<number, { at: number; run: () => void }>()
  const clock: Clock = {
    set: (run, ms) => {
      due.set(++next, { at: now + ms, run })
      return next
    },
    clear: (t) => void due.delete(t as number),
  }
  const advance = (ms: number) => {
    const until = now + ms
    for (;;) {
      const first = [...due.entries()].filter(([, d]) => d.at <= until).sort((a, b) => a[1].at - b[1].at)[0]
      if (!first) {
        break
      }
      due.delete(first[0])
      now = first[1].at
      first[1].run()
    }
    now = until
  }
  return { clock, advance }
}

// An intent, and every phase it showed.
function made(still = false) {
  const { clock, advance } = fake()
  const seen: Phase[] = []
  const intent = new Intent<string>('draft', (s: Shown<string>) => seen.push(s.phase), () => still, clock)
  return { intent, advance, seen }
}

test('the thresholds are 100 ms and 400 ms', () => {
  assert.equal(BUSY, 100)
  assert.equal(MOTION, 400)
})

test('a fast write shows its value at once and never says it is pending', () => {
  const { intent, advance, seen } = made()
  const w = intent.start('open')
  assert.equal(intent.shown.value, 'open', 'the intended value at once')
  assert.equal(busy(intent.shown.phase), false)
  advance(40)
  intent.settle(w, null)
  advance(1000)
  assert.deepEqual(seen, ['quiet', 'idle'])
  assert.equal(intent.shown.value, 'open')
  assert.equal(intent.confirmed, 'open')
})

test('a 200 ms write is pending past 100 ms, and never moves', () => {
  const { intent, advance, seen } = made()
  const w = intent.start('open')
  advance(99)
  assert.equal(busy(intent.shown.phase), false)
  advance(1)
  assert.equal(busy(intent.shown.phase), true)
  assert.equal(moving(intent.shown.phase), false)
  advance(100)
  intent.settle(w, null)
  advance(1000)
  assert.deepEqual(seen, ['quiet', 'busy', 'idle'])
})

test('a 600 ms write moves past 400 ms', () => {
  const { intent, advance, seen } = made()
  const w = intent.start('open')
  advance(399)
  assert.equal(moving(intent.shown.phase), false)
  advance(1)
  assert.equal(moving(intent.shown.phase), true)
  advance(200)
  intent.settle(w, null)
  assert.deepEqual(seen, ['quiet', 'busy', 'moving', 'idle'])
  assert.equal(intent.shown.value, 'open')
})

test('under reduced motion a 600 ms write is pending but never moves', () => {
  const { intent, advance, seen } = made(true)
  const w = intent.start('open')
  advance(600)
  assert.equal(busy(intent.shown.phase), true)
  assert.equal(moving(intent.shown.phase), false)
  intent.settle(w, null)
  assert.ok(!seen.includes('moving'))
})

test("an element's pending state is set only past 100 ms, moves past 400 ms, and clears as the write ends", () => {
  const { clock, advance } = fake()
  const attrs = new Map<string, string>()
  const el = { setAttribute: (k: string, v: string) => attrs.set(k, v), removeAttribute: (k: string) => attrs.delete(k) } as unknown as Element
  assert.equal(pending(false, clock)(el), undefined, 'nothing under way, nothing set')
  const end = pending(true, clock)(el) as () => void
  advance(99)
  assert.equal(attrs.has('aria-busy'), false, 'a quick write never flashes')
  advance(1)
  assert.equal(attrs.get('aria-busy'), 'true')
  assert.equal(attrs.has('data-moving'), false)
  advance(300)
  assert.equal(attrs.has('data-moving'), true)
  end()
  assert.equal(attrs.size, 0)
  const quick = pending(true, clock)(el) as () => void
  advance(50)
  quick()
  advance(1000)
  assert.equal(attrs.size, 0, 'a write that ended before 100 ms set nothing')
})

test('a prediction is said "Saving…" only past 100 ms, "Saved" once read back where it stood, and nothing where it did not', () => {
  const { clock, advance } = fake()
  const el = { textContent: '' } as Element
  const end = saying(true, true, clock)(el) as () => void
  advance(99)
  assert.equal(el.textContent, '', 'a quick write never speaks')
  advance(1)
  assert.equal(el.textContent, 'Saving…')
  end()
  saying(false, true, clock)(el)
  assert.equal(el.textContent, 'Saved', 'read back, where it stood')
  saying(false, true, clock)(el)
  assert.equal(el.textContent, 'Saved', 'said once, kept')
  const refused = saying(true, true, clock)(el) as () => void
  advance(100)
  refused()
  saying(false, false, clock)(el)
  assert.equal(el.textContent, '', 'a refusal is never said saved')
  el.textContent = 'Saved'
  const quick = saying(true, true, clock)(el) as () => void
  advance(50)
  quick()
  saying(false, true, clock)(el)
  advance(1000)
  assert.equal(el.textContent, 'Saved', 'a write read back within 100 ms says nothing new')
})

test("a property's intended value is drawn as its edit would leave it", () => {
  const status: Edit = { kind: 'pick', write: 'move', field: 'status', current: 'todo', options: [{ value: 'todo', label: 'To do' }, { value: 'doing', label: 'Doing' }] }
  assert.equal(intended({ label: 'Status', value: 'To do', edit: status }, status, 'doing').value, 'Doing', 'a choice by its label')
  const lifecycle = { label: 'Status', value: 'todo', kind: 'status', states: {} } as unknown as Prop
  assert.equal(intended(lifecycle, status, 'doing').value, 'doing', "a lifecycle's state as it is")
  const placed: Prop = { label: 'Project members', value: null, people: ['a@x'] }
  assert.deepEqual(intended(placed, { ...status, multi: true }, 'a@x,b@x').people, ['a@x', 'b@x'])
  assert.deepEqual((intended(placed, { ...status, multi: true }, 'a@x,b@x').edit as Edit).current, ['a@x', 'b@x'], 'its editor opens on the intended choice, so the next builds on it')
  assert.equal((intended({ label: 'Status', value: 'To do', edit: status }, status, 'doing').edit as Edit).current, 'doing')
  const due: Edit = { kind: 'date', write: 'set', field: 'due' }
  assert.equal(intended({ label: 'Due', value: '2026-12-01' }, due, '2026-12-24').value, '2026-12-24')
})

// An answer as the write path reads it: stood, or why not.
type Said = { ok: true } | { ok: false; reason: string }
const why = (a: Said) => (a.ok ? null : a.reason)
const lost = (): Said => ({ ok: false, reason: 'it may have been written all the same' })
const unsure = (a: Said) => !a.ok && a.reason === (lost() as { reason: string }).reason

// A post the test answers when it chooses.
function held() {
  let answer!: (a: Said) => void
  let fail!: (e: unknown) => void
  const posted = new Promise<Said>((res, rej) => {
    answer = res
    fail = rej
  })
  return { posted, answer, fail }
}

test('a refused write returns its element to the last confirmed value and says why', async () => {
  const { intent } = made()
  const post = held()
  const going = written(intent, 'closed', () => post.posted, why, lost, () => lost(), unsure)
  assert.equal(intent.shown.value, 'closed', 'shown at once')
  post.answer({ ok: false, reason: 'only its owner may close it' })
  const { current } = await going
  assert.equal(current, true)
  assert.deepEqual(intent.shown, { value: 'draft', phase: 'idle', reason: 'only its owner may close it' })
})

test('a write whose post fails returns its element to the last confirmed value and says why', async () => {
  const { intent } = made()
  const post = held()
  const going = written(intent, 'closed', () => post.posted, why, lost, () => lost(), unsure)
  post.fail(new TypeError('Failed to fetch'))
  const { answer } = await going
  assert.deepEqual(answer, lost())
  assert.deepEqual(intent.shown, { value: 'draft', phase: 'idle', reason: 'it may have been written all the same' })
})

const skipped = (): Said => ({ ok: false, reason: 'never sent' })

test('three quick writes: the first flies, the second is never sent, the third is sent once the first answers', async () => {
  const { intent } = made()
  const posts: { value: string; post: ReturnType<typeof held> }[] = []
  const posting = (value: string) => () => {
    const post = held()
    posts.push({ value, post })
    return post.posted
  }
  const one = written(intent, 'a', posting('a'), why, lost, skipped, unsure)
  const two = written(intent, 'b', posting('b'), why, lost, skipped, unsure)
  const three = written(intent, 'c', posting('c'), why, lost, skipped, unsure)
  assert.equal(intent.shown.value, 'c', 'the latest intent shows at once')
  assert.deepEqual(
    posts.map((p) => p.value),
    ['a'],
    'one write in flight at a time',
  )
  posts[0].post.answer({ ok: false, reason: 'too late to matter' })
  assert.deepEqual(await one, { answer: { ok: false, reason: 'too late to matter' }, current: false }, 'its late answer is ignored')
  assert.deepEqual(await two, { answer: skipped(), current: false }, 'a write superseded before it left is never sent')
  await new Promise((r) => setImmediate(r))
  assert.deepEqual(
    posts.map((p) => p.value),
    ['a', 'c'],
  )
  assert.equal(intent.shown.value, 'c', 'the stale refusal changed nothing shown')
  posts[1].post.answer({ ok: true })
  assert.deepEqual(await three, { answer: { ok: true }, current: true })
  assert.deepEqual(intent.shown, { value: 'c', phase: 'idle', reason: null })
  assert.equal(intent.confirmed, 'c')
})

test('a write superseded in flight that stood is what the element returns to should the newer be refused', async () => {
  const { intent } = made()
  const first = held()
  const second = held()
  const one = written(intent, 'a', () => first.posted, why, lost, skipped, unsure)
  const two = written(intent, 'b', () => second.posted, why, lost, skipped, unsure)
  first.answer({ ok: true })
  assert.equal((await one).current, false)
  assert.equal(intent.shown.value, 'b')
  assert.equal(intent.confirmed, 'a', 'what the server now holds')
  await new Promise((r) => setImmediate(r))
  second.answer({ ok: false, reason: 'only its owner may set it' })
  assert.equal((await two).current, true)
  assert.deepEqual(intent.shown, { value: 'a', phase: 'idle', reason: 'only its owner may set it' })
})

test('more quick writes than the server lets one person keep waiting send only two, one at a time', async () => {
  const { intent } = made()
  let flying = 0
  let most = 0
  let sent = 0
  const posting = () => {
    sent++
    most = Math.max(most, ++flying)
    return new Promise<Said>((r) => setImmediate(() => (flying--, r({ ok: true }))))
  }
  const writes = ['a', 'b', 'c', 'd', 'e', 'f'].map((v) => written(intent, v, posting, why, lost, skipped, unsure))
  const done = await Promise.all(writes)
  assert.equal(most, 1, 'one request at a time on the element')
  assert.equal(sent, 2, 'the first, then only the latest')
  assert.deepEqual(
    done.map((d) => d.current),
    [false, false, false, false, false, true],
  )
  assert.equal(intent.confirmed, 'f')
})

test("a write's first post that got no answer is sent once more, and only once", async () => {
  let sent = 0
  const flaky = () => (++sent === 1 ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve('asked to sign'))
  assert.equal(await retried(flaky), 'asked to sign')
  assert.equal(sent, 2)
  sent = 0
  const down = () => {
    sent++
    return Promise.reject(new TypeError('Failed to fetch'))
  }
  await assert.rejects(retried(down), TypeError, "a second failure is the write's")
  assert.equal(sent, 2)
  sent = 0
  assert.equal(await retried(() => Promise.resolve(++sent)), 1, 'an answered post is sent once')
})

test('a value posted is said as its edit says what it holds, so a kept draft compares with the page', () => {
  const placed: Edit = { kind: 'pick', write: 'place', field: 'members', multi: true, current: ['a@x', 'b@x'] }
  assert.equal(spoken(placed, 'a@x,b@x'), editValue(placed))
  assert.equal(spoken(placed, editValue(placed)), editValue(placed))
  const title: Edit = { kind: 'text', write: 'set', field: 'title', current: 'Ploughs, harrows' }
  assert.equal(spoken(title, 'Ploughs, harrows'), editValue(title), 'a text keeps its commas')
})

test('an idle element takes the value the page reads now as confirmed; one writing keeps its intent', async () => {
  const { intent } = made()
  const post = held()
  const going = written(intent, 'open', () => post.posted, why, lost, skipped, unsure)
  intent.confirm('moved by another')
  assert.equal(intent.shown.value, 'open', 'a write under way keeps its intent')
  post.answer({ ok: true })
  await going
  intent.confirm('moved by another')
  assert.equal(intent.confirmed, 'moved by another')
  assert.equal(intent.shown.value, 'moved by another')
})

test('a write lost on the way holds back every write to its element until the page is loaded again, lest the lost one commit last', async () => {
  const { intent } = made()
  const first = held()
  let sent = 0
  const one = written(intent, 'a', () => first.posted, why, lost, skipped, unsure)
  const two = written(intent, 'b', () => (sent++, Promise.resolve<Said>({ ok: true })), why, lost, skipped, unsure)
  first.fail(new TypeError('the proof got no answer'))
  assert.equal((await one).current, false)
  assert.deepEqual(await two, { answer: lost(), current: true })
  assert.equal(sent, 0, 'never posted while the first may still be running')
  assert.deepEqual(intent.shown, { value: 'draft', phase: 'idle', reason: 'it may have been written all the same' })
  const three = await written(intent, 'c', () => (sent++, Promise.resolve<Said>({ ok: true })), why, lost, skipped, unsure)
  assert.deepEqual(three, { answer: lost(), current: true }, 'a write made after is held too')
  assert.equal(sent, 0)
  assert.equal(intent.shown.value, 'draft')
})
