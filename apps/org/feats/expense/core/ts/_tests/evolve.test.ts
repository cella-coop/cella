// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core and this feat, in a transaction
// rolled back after: the log folded by expense's SQL folds and replayed
// by its evolve gives the same expenses and commitments, row for row,
// an erasure taking a member's from both; evolve refuses a claim whose
// figures do not make its total and an event on an expense not there;
// and a difference is named. Run by `cella test slice expense`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { replay, type Entry } from '../shared/models/expense.ts'
import { against } from '../server/drivers/pg/replay.ts'

const db = new pg.Client()
const sofia = 'sofia@evolved.example'
const lea = 'lea@evolved.example'
const hugo = 'hugo@evolved.example'
const ids = ['ex-9901', 'ex-9902']
let circle = ''

const entry = (n: number, op: string, payload: Record<string, unknown>, actor = sofia, date = '2041-02-01'): Entry => ({ n, op, actor, date, payload })
const claim = (n: number, expense: string, member: string, receipt: string | null, amount = 180_00) =>
  entry(n, 'expense:expense:capture', {
    expense, circle, member, day: '2041-01-30', category: '6251', net: 150_00, vat: 30_00, amount,
    label: { $commit: String(n).padStart(2, '0').repeat(32) }, receipt: receipt && { $commit: receipt.repeat(32) },
  }, member)
const act = (n: number, verb: string, expense: string, actor: string, date: string) =>
  entry(n, `expense:expense:${verb}`, { expense, circle, amount: 180_00, day: date }, actor, date)

// The fixture log: two claims, one submitted, approved and reimbursed,
// the other submitted and refused; then Sofia erases her receipts.
const log = (): Entry[] => [
  claim(1, 'ex-9901', sofia, null),
  claim(2, 'ex-9902', lea, 'ab'),
  act(3, 'submit', 'ex-9901', sofia, '2041-02-03'),
  act(4, 'approve', 'ex-9901', hugo, '2041-02-04'),
  act(5, 'reimburse', 'ex-9901', hugo, '2041-02-05'),
  act(6, 'submit', 'ex-9902', lea, '2041-02-03'),
  act(7, 'refuse', 'ex-9902', hugo, '2041-02-06'),
  entry(8, 'person:person:erase', { person: sofia, $erasure: { subject: sofia, erased: ['expense-receipt'] } }, sofia, '2041-02-07'),
]

// Folds each entry as `cella.fold_log` does: by expense's own fold, then
// its erasures.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    const verb = e.op.startsWith('expense:expense:') ? e.op.slice('expense:expense:'.length) : null
    if (verb) {
      await db.query(`SELECT expense.fold_${verb}($1)`, [{ ...e, cause: null }])
    }
    await db.query('SELECT cella.fold_erasures($1, $2)', [e.n, e.payload])
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  circle = (await db.query<{ c: string }>('SELECT circle.assembly() AS c')).rows[0].c
  await fold(log())
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same expenses and commitments, row for row', async () => {
  const state = replay(log())
  assert.deepEqual([...state.keys()].sort(), ids)
  assert.equal(state.get('ex-9901')?.status, 'reimbursed')
  assert.equal(state.get('ex-9901')?.label.commitment, null, 'the erasure took Sofia\'s')
  assert.equal(state.get('ex-9902')?.receipt?.commitment, 'ab'.repeat(32))
  assert.deepEqual(await against(db, state, ids), [])
})

test('evolve refuses a claim whose figures do not make its total, and an event on an expense not there', () => {
  assert.throws(() => replay([claim(9, 'ex-9903', sofia, null, 200_00)]), /entry 9 claims ex-9903 for 20000 cents, but its figures come to 18000/)
  assert.throws(() => replay([act(9, 'submit', 'ex-9904', sofia, '2041-02-03')]), /submitted ex-9904, which no claim made/)
})

test('a row or a commitment evolve does not hold as the fold does is named', async () => {
  const state = replay(log())
  const refused = state.get('ex-9902')
  assert.ok(refused)
  state.set('ex-9902', { ...refused, status: 'approved', receipt: null })
  const differ = await against(db, state, ids)
  assert.equal(differ.length, 2)
  assert.match(differ[0], /^ex-9902: evolved .*"status":"approved".*, folded .*"status":"refused"/)
  assert.match(differ[1], new RegExp(`^commitment expense\\.expense\\.receipt ${lea} 2 ${'ab'.repeat(32)}: folded, and evolved from no entry$`))
})
