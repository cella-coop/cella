// The rule builder: a rule's arrow runs once, to a tree; decide reads the
// tree in three-valued logic, refusing on false and never on unknown.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decide, rule, truth } from '../src/index.ts'

interface S {
  status: string | null
  amount: number | null
  label: string | null
  lines: { amount: number | null }[]
}

test('a rule\'s arrow runs once, at build, and leaves a tree', () => {
  let runs = 0
  const r = rule<S>({
    on: 'x:y:submit',
    when: (s) => {
      runs += 1
      return s.status.eq('draft').and(s.amount.gt(0).not())
    },
    refuse: { reason: 'r', fix: 'f' },
  })
  decide([r], 'x:y:submit', { status: 'draft', amount: 0 })
  decide([r], 'x:y:submit', { status: 'sent', amount: 1 })
  assert.equal(runs, 1)
  assert.deepEqual(r.on, ['x:y:submit'])
  assert.deepEqual(r.when, {
    kind: 'and',
    left: { kind: 'compare', op: '==', left: { kind: 'field', name: 'status' }, right: { kind: 'value', value: 'draft' } },
    right: { kind: 'not', of: { kind: 'compare', op: '>', left: { kind: 'field', name: 'amount' }, right: { kind: 'value', value: 0 } } },
  })
})

test('equality is CEL\'s, missing equal to missing; an order or a list test over a missing value is unknown', () => {
  const at = (e: (s: import('../src/index.ts').Fields<S>) => import('../src/index.ts').Cond, state: Partial<S>) =>
    truth(rule<S>({ on: 'o', when: e, refuse: { reason: '', fix: '' } }).when, state)
  assert.equal(at((s) => s.status.eq(null), { status: null }), true)
  assert.equal(at((s) => s.status.ne('a'), { status: null }), true)
  assert.equal(at((s) => s.amount.lt(3), { amount: null }), null)
  assert.equal(at((s) => s.amount.lt(3).not(), { amount: null }), null)
  assert.equal(at((s) => s.status.in(['a', 'b']), { status: null }), null)
  assert.equal(at((s) => s.status.in(['a', 'b']), { status: 'b' }), true)
  assert.equal(at((s) => s.status.exists(), { status: null }), false)
  // A list of none has no SQL, so the builder refuses it.
  assert.throws(() => at((s) => s.status.in([]), { status: 'a' }), /a list of one value at least/)
  // Kleene's and and or: false wins an and, true an or, over unknown.
  assert.equal(at((s) => s.amount.lt(3).and(s.status.eq('z')), { amount: null, status: 'a' }), false)
  assert.equal(at((s) => s.amount.lt(3).or(s.status.eq('a')), { amount: null, status: 'a' }), true)
  assert.equal(at((s) => s.amount.lt(3).or(s.status.eq('z')), { amount: null, status: 'a' }), null)
})

test('size counts characters; count and sum fold over a declared list', () => {
  const at = (e: (s: import('../src/index.ts').Fields<S>) => import('../src/index.ts').Cond, state: Partial<S>) =>
    truth(rule<S>({ on: 'o', when: e, refuse: { reason: '', fix: '' } }).when, state)
  assert.equal(at((s) => s.label.size().eq(3), { label: 'été' }), true)
  assert.equal(at((s) => s.lines.count().eq(2), { lines: [{ amount: 1 }, { amount: null }] }), true)
  assert.equal(at((s) => s.lines.sum('amount').eq(5), { lines: [{ amount: 2 }, { amount: 3 }, { amount: null }] }), true)
  assert.equal(at((s) => s.lines.sum('amount').eq(0), { lines: [] }), true)
  // Numbers are whole, as cents, so TypeScript sums as SQL does.
  assert.throws(() => at((s) => s.lines.sum('amount').eq(3), { lines: [{ amount: 1.5 }, { amount: 1.5 }] }), /whole numbers alone/)
  assert.throws(() => at((s) => s.amount.eq(0.3), {}), /whole numbers alone/)
  assert.throws(() => at((s) => s.amount.eq(1), { amount: 0.5 }), /whole numbers alone/)
  // A partial sum past the safe integers is refused, though the total
  // comes back within them.
  assert.throws(() => at((s) => s.lines.sum('amount').eq(1), { lines: [{ amount: 9007199254740991 }, { amount: 2 }, { amount: -9007199254740991 }] }), /whole numbers alone/)
})

test('a rule compares like with like: its types say so, and decide refuses a state that does not', () => {
  // @ts-expect-error a number is never compared with a string
  rule<S>({ on: 'o', when: (s) => s.amount.eq('1'), refuse: { reason: '', fix: '' } })
  // @ts-expect-error nor a string with a number
  rule<S>({ on: 'o', when: (s) => s.status.in([1]), refuse: { reason: '', fix: '' } })
  const r = rule<S>({ on: 'o', when: (s) => s.amount.eq(1), refuse: { reason: '', fix: '' } })
  assert.throws(() => truth(r.when, { amount: '1' }), /like with like/)
  assert.equal(truth(r.when, { amount: null }), false)
})

test('decide names the first rule on the op that refuses, never one that is unknown', () => {
  const first = rule<S>({ on: ['o'], when: (s) => s.amount.gt(0), refuse: { reason: 'positive', fix: '' } })
  const second = rule<S>({ on: ['o', 'p'], when: (s) => s.status.eq('draft'), refuse: { reason: 'draft', fix: '' } })
  assert.equal(decide([first, second], 'o', { amount: 0, status: 'sent' }), first)
  assert.equal(decide([first, second], 'o', { amount: null, status: 'sent' }), second)
  assert.equal(decide([first, second], 'p', { amount: 0, status: 'draft' }), null)
  assert.equal(decide([first, second], 'o', { amount: null, status: 'draft' }), null)
})
