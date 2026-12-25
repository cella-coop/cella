// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core and this feat, in a transaction
// rolled back after: the log folded by expense's SQL folds and replayed
// by its evolve gives the same expenses and commitments, row for row,
// the founding's carried rows among them, an erasure taking a member's
// from both; evolve moves an expense by its lifecycle's step, refusing
// a move from a status not its as the trigger refuses it, and refuses a
// claim whose figures do not make its total and an event on an expense
// not there; and a difference is named. Run by `cella test slice expense`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { base } from '@cella/org-db'
import { replay as replayed, versions, type Entry } from '../shared/models/expense.ts'
import { against } from '../server/drivers/pg/replay.ts'

const db = new pg.Client()
const replay = (entries: Entry[]) => replayed(entries, base)
const sofia = 'sofia@evolved.example'
const lea = 'lea@evolved.example'
const hugo = 'hugo@evolved.example'
const ids = ['ex-9900', 'ex-9901', 'ex-9902']
let circle = ''

const entry = (n: number, op: string, payload: Record<string, unknown>, actor = sofia, date = '2041-02-01'): Entry => ({ n, op, actor, date, payload, v: versions })
const claim = (n: number, expense: string, member: string, receipt: string | null, amount = 180_00) =>
  entry(n, 'expense:expense:capture', {
    expense, circle, member, day: '2041-01-30', category: '6251', net: 150_00, vat: 30_00, amount,
    label: { $commit: String(n).padStart(2, '0').repeat(32) }, receipt: receipt && { $commit: receipt.repeat(32) },
  }, member)
const act = (n: number, verb: string, expense: string, actor: string, date: string) =>
  entry(n, `expense:expense:${verb}`, { expense, circle, amount: 180_00, day: date }, actor, date)

// The fixture log: a founding carrying an approved expense of Sofia's,
// its amounts as their text, whole cents; two claims, Sofia's with its
// receipt submitted, approved and reimbursed, Léa's submitted and
// refused; then Sofia erases her receipts, the label and receipt of
// both of hers.
const log = (): Entry[] => [
  entry(1, 'membership-motion:scope:found', {
    carried: {
      tables: [{
        table: 'expense.expense',
        rows: [{
          circle, id: 'ex-9900', member: sofia, day: '2041-01-20', label: { $commit: 'ee'.repeat(32) }, category: '606', currency: 'EUR',
          net: '4000', vat: '800', levies: null, receipt: { $commit: 'ef'.repeat(32) }, status: 'approved',
          submitted: '2041-01-21', decided: '2041-01-22', decider: hugo, reimbursed: null, body: null,
        }],
      }],
      sequences: {},
    },
  }),
  claim(2, 'ex-9901', sofia, 'cd'),
  claim(3, 'ex-9902', lea, 'ab'),
  act(4, 'submit', 'ex-9901', sofia, '2041-02-03'),
  act(5, 'approve', 'ex-9901', hugo, '2041-02-04'),
  act(6, 'reimburse', 'ex-9901', hugo, '2041-02-05'),
  act(7, 'submit', 'ex-9902', lea, '2041-02-03'),
  act(8, 'refuse', 'ex-9902', hugo, '2041-02-06'),
  entry(9, 'person:person:erase', { person: sofia, $erasure: { subject: sofia, erased: ['expense-receipt'] } }, sofia, '2041-02-07'),
]

// Folds each entry as `cella.fold_log` does: the founding's carried rows,
// an action by expense's own fold, then each entry's erasures.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.n === 1) {
      await db.query('SELECT cella.fold_carried($1, $2)', [e.n, e.payload.carried])
    }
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
  await fold(log().slice(0, -1))
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same expenses and commitments, row for row, the founding\'s carried among them', async () => {
  const state = replay(log().slice(0, -1))
  assert.deepEqual([...state.keys()].sort(), ids)
  assert.deepEqual([state.get('ex-9900')?.net, state.get('ex-9900')?.vat, state.get('ex-9900')?.receipt], [40_00, 8_00, { commitment: 'ef'.repeat(32), n: 1 }])
  assert.equal(state.get('ex-9901')?.status, 'reimbursed')
  assert.deepEqual(await against(db, state, ids), [])
})

test('an erasure takes the member\'s labels and receipts from both, the carried and the claimed, and leaves another\'s', async () => {
  await fold(log().slice(-1))
  const state = replay(log())
  for (const id of ['ex-9900', 'ex-9901']) {
    assert.deepEqual([state.get(id)?.label.commitment, state.get(id)?.receipt?.commitment], [null, null], `the erasure took Sofia's ${id}`)
  }
  assert.equal(state.get('ex-9902')?.receipt?.commitment, 'ab'.repeat(32))
  assert.deepEqual(await against(db, state, ids), [])
})

test('evolve moves an expense by its lifecycle\'s step, refusing a move from a status not its, as the trigger refuses it', async () => {
  assert.throws(() => replay([...log(), act(10, 'reimburse', 'ex-9902', hugo, '2041-02-08')]), /expense:expense:reimburse: the expense is refused, not approved/)
  assert.throws(() => replay([...log(), act(10, 'submit', 'ex-9901', sofia, '2041-02-08')]), /expense:expense:submit: the expense is reimbursed, not draft/)
  assert.throws(() => replay([...log(), act(10, 'approve', 'ex-9900', hugo, '2041-02-08')]), /expense:expense:approve: the expense is approved, not submitted/)
  await db.query('SAVEPOINT refused')
  await assert.rejects(fold([act(10, 'reimburse', 'ex-9902', hugo, '2041-02-08')]), /ex-9902 is refused, and cannot become reimbursed/)
  await db.query('ROLLBACK TO SAVEPOINT refused')
})

test('evolve refuses a claim whose figures do not make its total, and an event on an expense not there', () => {
  assert.throws(() => replay([claim(9, 'ex-9903', sofia, null, 200_00)]), /entry 9 claims ex-9903 for 20000 minor units of EUR, but its figures come to 18000/)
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
  assert.match(differ[1], new RegExp(`^commitment expense\\.expense\\.receipt ${lea} 3 ${'ab'.repeat(32)}: folded, and evolved from no entry$`))
})

// A founding carried before amounts were minor units and rows named their
// currency: until launch a log is rebuilt, never upgraded, so the fold and
// evolve both refuse it, naming the entry, and neither fills it with null.
test('a founding in an earlier shape, an amount as 40.00 or a row with no currency, is refused by fold and evolve alike', async () => {
  const founding = log()[0]
  const row = (founding.payload.carried as { tables: { rows: Record<string, unknown>[] }[] }).tables[0].rows[0]
  const shaped = (r: Record<string, unknown>): Entry => ({
    ...founding,
    payload: { carried: { tables: [{ table: 'expense.expense', rows: [r] }], sequences: {} } },
  })
  const { currency: _, ...nameless } = row
  for (const [old, why] of [[{ ...row, net: '40.00' }, /not in minor units/], [nameless, /no currency/]] as const) {
    await db.query('SAVEPOINT stale')
    await assert.rejects(db.query('SELECT cella.fold_carried($1, $2)', [1, shaped(old).payload.carried]),
      /entry 1 carries expense\.expense in a shape before this one .*rebuild the database with cella db reset/)
    await db.query('ROLLBACK TO SAVEPOINT stale')
    assert.throws(() => replay([shaped(old)]), new RegExp(`entry 1 carries ex-9900 .*${why.source}.*cella db reset`))
  }
})
