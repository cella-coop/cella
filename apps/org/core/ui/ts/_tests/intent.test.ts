// A write's intent on its element, as immediate intent paces it: the
// intended value at once, pending only past 100 ms and moving only past
// 400 ms, never under reduced motion. Run by `cella test slice ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BUSY, Intent, MOTION, busy, moving, type Clock, type Phase, type Shown } from '../src/models/intent.ts'
import { intended, type Edit, type Prop } from '../src/models/view.ts'
import { pending } from '../src/attachments/pending.ts'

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

test("a property's intended value is drawn as its edit would leave it", () => {
  const status: Edit = { kind: 'pick', write: 'move', field: 'status', current: 'todo', options: [{ value: 'todo', label: 'To do' }, { value: 'doing', label: 'Doing' }] }
  assert.equal(intended({ label: 'Status', value: 'To do', edit: status }, status, 'doing').value, 'Doing', 'a choice by its label')
  const lifecycle = { label: 'Status', value: 'todo', kind: 'status', states: {} } as unknown as Prop
  assert.equal(intended(lifecycle, status, 'doing').value, 'doing', "a lifecycle's state as it is")
  const crew: Prop = { label: 'Crew', value: null, people: ['a@x'] }
  assert.deepEqual(intended(crew, { ...status, multi: true }, 'a@x,b@x').people, ['a@x', 'b@x'])
  const due: Edit = { kind: 'date', write: 'set', field: 'due' }
  assert.equal(intended({ label: 'Due', value: '2026-12-01' }, due, '2026-12-24').value, '2026-12-24')
})
