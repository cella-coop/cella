// A record's predicted writes as a chain (immediate intent): each is sent
// only once every write made before it stood; one refused, lost or
// superseded before it left takes every write after it with it, none of
// them sent, and the record says why by the write that did not stand.
// Driven through `written`, the kit's one-write-at-a-time path. Run by
// `cella test slice ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Chain } from '../src/models/chain.ts'
import { Intent, written } from '../src/models/intent.ts'

interface A {
  ok: boolean
  why?: string
  unsure?: boolean
}

const answers = {
  stood: (a: A) => a.ok,
  reason: (a: A) => a.why ?? 'not made',
  unsure: (a: A) => !!a.unsure,
  refused: (why: string): A => ({ ok: false, why }),
  lost: (): A => ({ ok: false, why: 'lost', unsure: true }),
}
const skipped = (): A => ({ ok: false, why: 'superseded' })

// A record whose writes the test answers by hand, in the order they are
// sent: what was sent, and why the record says it is the one read last.
function record() {
  const intent = new Intent<string>('draft', () => {})
  let why: { action: string; reason: string } | null | undefined
  const chain = new Chain<A>(answers, (w) => (why = w))
  const sent: string[] = []
  const waiting: ((a: A | Error) => void)[] = []
  const press = (action: string, value: string) => {
    const { posting, finish } = chain.next(action)
    const post = () =>
      new Promise<A>((resolve, reject) => {
        sent.push(action)
        waiting.push((a) => (a instanceof Error ? reject(a) : resolve(a)))
      })
    return written(intent, value, posting(post), (a) => (a.ok ? null : (a.why ?? 'not made')), answers.lost, skipped, (a) => !!a.unsure).then(async ({ answer }) => {
      await finish(answer)
      return answer
    })
  }
  const answer = async (a: A | Error) => {
    for (let i = 0; i < 20 && !waiting.length; i++) {
      await Promise.resolve()
    }
    waiting.shift()?.(a)
  }
  return { intent, press, answer, sent, why: () => why }
}

test('writes that each stand are sent in turn, and the record says nothing', async () => {
  const r = record()
  const submit = r.press('submit', 'submitted')
  await r.answer({ ok: true })
  await submit
  const approve = r.press('approve', 'approved')
  await r.answer({ ok: true })
  await approve
  assert.deepEqual(r.sent, ['submit', 'approve'])
  assert.equal(r.why(), null)
})

test('a refused write takes the one waiting on it: never sent, and the record says why by the refused one', async () => {
  const r = record()
  const submit = r.press('submit', 'submitted')
  const approve = r.press('approve', 'approved')
  assert.equal(r.intent.shown.value, 'approved', 'the waiting write shows at once')
  await r.answer({ ok: false, why: 'not your expense' })
  const [s, a] = await Promise.all([submit, approve])
  assert.deepEqual(r.sent, ['submit'])
  assert.equal(s.why, 'not your expense')
  assert.equal(a.why, 'not your expense')
  assert.deepEqual(r.why(), { action: 'submit', reason: 'not your expense' })
  assert.equal(r.intent.shown.value, 'draft', 'the record read last again')
})

test('three writes: the middle one superseded before it left takes the last with it, though the first stands', async () => {
  const r = record()
  const submit = r.press('submit', 'submitted')
  const approve = r.press('approve', 'approved')
  const reimburse = r.press('reimburse', 'reimbursed')
  await r.answer({ ok: true })
  const [, a, re] = await Promise.all([submit, approve, reimburse])
  assert.deepEqual(r.sent, ['submit'], 'neither the superseded approval nor the reimbursement made on it is sent')
  assert.equal(a.why, 'superseded')
  assert.equal(re.why, 'superseded')
  assert.deepEqual(r.why(), { action: 'approve', reason: 'superseded' })
})

test('a write lost on the way, with one waiting on it: the waiting one is never sent, and the record says why by the lost one', async () => {
  const r = record()
  const submit = r.press('submit', 'submitted')
  const approve = r.press('approve', 'approved')
  await r.answer(new Error('connection dropped'))
  await Promise.all([submit, approve])
  assert.deepEqual(r.sent, ['submit'])
  assert.deepEqual(r.why(), { action: 'submit', reason: 'lost' })
})

test('a write pressed while the one before it flies is sent once that one stood, and both stand', async () => {
  const r = record()
  const submit = r.press('submit', 'submitted')
  const approve = r.press('approve', 'approved')
  assert.equal(r.intent.shown.value, 'approved', 'the waiting write shows at once')
  await r.answer({ ok: true })
  await submit
  assert.deepEqual(r.sent, ['submit', 'approve'], 'the approval is sent once the submission stood')
  await r.answer({ ok: true })
  await approve
  assert.equal(r.why(), null)
  assert.equal(r.intent.shown.value, 'approved')
})

test('once a refused chain has ended, the write made again starts a chain of its own, sent, and the mark goes', async () => {
  const r = record()
  const first = r.press('submit', 'submitted')
  const approve = r.press('approve', 'approved')
  await r.answer({ ok: false, why: 'not your expense' })
  await Promise.all([first, approve])
  assert.deepEqual(r.why(), { action: 'submit', reason: 'not your expense' })
  const again = r.press('submit', 'submitted')
  await r.answer({ ok: true })
  assert.equal((await again).ok, true)
  assert.deepEqual(r.sent, ['submit', 'submit'], 'made again, it is sent')
  assert.equal(r.why(), null)
})

test('after a write lost on the way, whose outcome is unknown, no write is sent until a reload', async () => {
  const r = record()
  const submit = r.press('submit', 'submitted')
  await r.answer(new Error('connection dropped'))
  await submit
  const again = r.press('submit', 'submitted')
  assert.equal((await again).why, 'lost')
  assert.deepEqual(r.sent, ['submit'])
})
