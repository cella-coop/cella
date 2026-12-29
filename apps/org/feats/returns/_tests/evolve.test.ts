// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core and this feat, unseeded, in a
// transaction rolled back after: the log folded by returns' SQL folds
// and replayed by its evolve gives the same terms, distributions, shares
// and parts, row for row, each part's quantity and amount commitment as
// the fold applies it; evolve refuses terms copied twice, a draft of a
// year approved, an approval of a distribution not there or approved on
// another day, a distribution distributed twice or before it is
// approved, and a part kept plain, as the folds and triggers refuse them
// or pass them over; replay starts from the rows the founding carried,
// and an erasure of a worker's payroll data takes their parts'
// commitments, as the folds do. Run by `cella test slice returns`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { base } from '@cella/org-db'
import { against } from '../server/drivers/pg/replay.ts'
import { allocate, evolve, replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const sacha = 'sacha@evolved.example'
const ana = 'ana@evolved.example'
const hex = (c: string) => ({ $commit: c.repeat(64) })
const day = '2041-03-01'
const rule =
  'The work share is divided {returns_salary: 100 % | more is stricter} by pay, {returns_hours: 0 % | more is stricter} by time worked ' +
  'and {returns_equal: 0 % | more is stricter} in equal parts; {returns_capital: 50 % | more is stricter} of an associate\'s part buys shares, ' +
  'and capital earns at most {returns_interest: 3.5 % | less is stricter}'

const entry = (n: number, op: string, payload: Record<string, unknown>, date = day): Entry => ({ n, op, actor: sacha, date, payload, v: versions })
const adopt = (n: number, policy: string) => entry(n, 'returns:terms:adopt', { policy, motion: 'm-2041-001', terms: policy.replaceAll('/', '-'), adopted: day })
const draft = (n: number, year: number, surplus: number, percents: number[], currency?: string) =>
  entry(n, 'returns:distribution:draft', {
    year, surplus, work: percents[0], legal: percents[1], development: percents[2], interest: percents[3], distribution: String(year), ...(currency ? { currency } : {}),
  })
const approve = (n: number, distribution: string, parts: Record<string, unknown>[], date = day) =>
  entry(n, 'returns:distribution:approve', { distribution, motion: 'm-2041-002', approved: date, parts }, date)
const distribute = (n: number, distribution: string) => entry(n, 'returns:distribution:distribute', { distribution, motion: 'm-2041-002' })
const save = (n: number, terms: string) => entry(n, 'returns:body:save-terms', { terms, snapshot: hex('0') })
const forget = (n: number, subject: string) => entry(n, 'person:person:forget', { erasure: { $erasure: { subject, erased: ['payroll'], restricted: [] } } })

let policy = ''

// The fixture log: a work share rule copied into terms; 2040's split
// drafted, then drafted again at another surplus, and 2041's at percents
// that leave minor units over, in the currency its entry names; 2040's
// approved with Sacha's part by pay and Ana's by hours and in equal
// parts, and distributed; and a body's save, which changes no row.
const log = (): Entry[] => [
  adopt(1, policy),
  draft(2, 2040, 90_000_00, [2500, 1500, 6000, 0]),
  draft(3, 2040, 100_000_00, [2500, 1500, 6000, 0]),
  draft(4, 2041, 1001, [3333, 3333, 3334, 0], 'ISK'),
  approve(5, '2040', [
    { worker: sacha, basis: 'salary', quantity: hex('1'), paid_in: 'ISK', amount: hex('2') },
    { worker: ana, basis: 'hours', quantity: hex('3'), amount: hex('4') },
    { worker: ana, basis: 'equal', quantity: null, amount: hex('5') },
  ]),
  distribute(6, '2040'),
  save(7, policy.replaceAll('/', '-')),
]

// Folds each entry as `cella.fold_log` does: each of returns' by its own
// fold, then each entry's erasures.
async function fold(entries: Entry[]) {
  const by: Record<string, string> = {
    'returns:terms:adopt': 'returns.fold_adopt',
    'returns:distribution:draft': 'returns.fold_draft',
    'returns:distribution:approve': 'returns.fold_approve',
    'returns:distribution:distribute': 'returns.fold_distribute',
  }
  for (const e of entries) {
    if (by[e.op]) {
      await db.query(`SELECT ${by[e.op]}($1)`, [{ ...e, cause: null }])
    }
    await db.query('SELECT cella.fold_erasures($1, $2)', [e.n, e.payload])
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`SET LOCAL cella.clock = '${day}'`)
  const { rows } = await db.query<{ id: string }>(`SELECT policy.adopt('ag', 'rule', $1, NULL, 'm-2041-001', 1, '2040-01-01'::date, NULL, NULL) AS id`, [rule])
  policy = rows[0].id
  await fold(log())
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same terms, distributions, shares and parts, row for row, each commitment as the fold applied it', async () => {
  const state = replay(log(), base)
  assert.deepEqual([...state.terms.values()], [{ id: policy.replaceAll('/', '-'), policy, adopted: day }])
  assert.deepEqual(state.distributions.get('2040'), { id: '2040', year: 2040, currency: base, surplus: 100_000_00, approved: day, distributed: day })
  assert.deepEqual(state.distributions.get('2041')?.currency, 'ISK')
  assert.deepEqual([...state.shares.values()].filter((s) => s.distribution === '2041').map((s) => s.amount), [334, 333, 334])
  assert.equal(state.shares.get('2040:work')?.amount, 25_000_00)
  assert.deepEqual([...state.parts.keys()], [`2040:${sacha}:salary`, `2040:${ana}:hours`, `2040:${ana}:equal`])
  assert.deepEqual(state.parts.get(`2040:${ana}:equal`)?.quantity, null)
  assert.deepEqual(await against(db, state), [])
})

test('evolve splits as cella.allocate does, and refuses terms copied twice, a draft of a year approved, an approval of a distribution not there or approved on another day, a distribution distributed twice or before it is approved, and a part kept plain', () => {
  assert.deepEqual(allocate(1001, [3333, 3333, 3334, 0]), [334, 333, 334, 0])
  assert.throws(() => replay([...log(), adopt(8, policy)], base), new RegExp(`entry 8 adopts ${policy}, which are copied into terms already`))
  assert.throws(() => replay([...log(), draft(8, 2040, 1, [10000, 0, 0, 0])], base), /entry 8 drafts 2040 again, approved on 2041-03-01/)
  assert.throws(() => replay([...log(), approve(8, '2039', [])], base), /entry 8 approves 2039, which the distributions do not hold/)
  assert.throws(() => replay([...log(), approve(8, '2041', [], '2041-03-02'), approve(9, '2041', [], '2041-03-03')], base), /entry 9 approves 2041, approved on 2041-03-02/)
  assert.throws(() => replay([...log(), distribute(8, '2040')], base), /entry 8 distributes 2040, distributed on 2041-03-01/)
  assert.throws(() => replay([...log(), distribute(8, '2041')], base), /entry 8 distributes 2041, not approved by 2041-03-01/)
  assert.throws(
    () => evolve(replay(log(), base), { type: 'approved', n: 8, distribution: '2041', date: day, parts: [{ worker: ana, basis: 'equal', paid_in: null, quantity: null, amount: 12 }] }),
    /entry 8 keeps the amount of ana@evolved\.example as 12, not as its commitment/,
  )
})

test('replay starts from the rows the founding carried, and an erasure of a worker\'s payroll data takes their parts\' commitments, as the folds do', async () => {
  const circle = (await db.query<{ c: string }>('SELECT circle.assembly() AS c')).rows[0].c
  const terms = [{
    circle, id: 'm-2038-004-1', policy: 'm-2038-004/1', from: 2038, salary: 100, hours: 0, equal: 0, capital: 50, interest: 0, adopted: '2038-05-20', body: null,
  }]
  const distributions = [
    { circle, id: '2039', year: 2039, currency: 'EUR', surplus: 50_000_00, basis: 'salary', approved: '2040-06-01', distributed: null, body: null },
    { circle, id: '2040', year: 2040, currency: 'EUR', surplus: 70_000_00, basis: 'salary', approved: null, distributed: null, body: null },
  ]
  const shares = [
    { circle, distribution: '2039', kind: 'work', percent: 25, amount: 12_500_00 },
    { circle, distribution: '2039', kind: 'legal', percent: 75, amount: 37_500_00 },
    { circle, distribution: '2040', kind: 'work', percent: 100, amount: 70_000_00 },
  ]
  const parts = [{ circle, distribution: '2039', worker: ana, basis: 'salary', quantity: hex('6'), paid_in: 'EUR', amount: hex('7') }]
  const founding = entry(1, 'membership-motion:scope:found', {
    carried: {
      tables: [
        { table: 'returns.terms', rows: terms },
        { table: 'returns.distribution', rows: distributions },
        { table: 'returns.share', rows: shares },
        { table: 'returns.part', rows: parts },
      ],
    },
  })
  const logged = [
    founding,
    draft(2, 2040, 80_000_00, [2500, 7500, 0, 0]),
    approve(3, '2040', [{ worker: sacha, basis: 'salary', quantity: hex('8'), paid_in: 'EUR', amount: hex('9') }]),
    distribute(4, '2039'),
    forget(5, ana),
  ]
  const state = replay(logged, base)
  assert.deepEqual(state.parts.get(`2039:${ana}:salary`), {
    distribution: '2039', worker: ana, basis: 'salary', paid_in: 'EUR', quantity: { commitment: null, n: 1 }, amount: { commitment: null, n: 1 },
  })
  assert.deepEqual(state.parts.get(`2040:${sacha}:salary`)?.amount, { commitment: '9'.repeat(64), n: 3 })
  assert.deepEqual(state.distributions.get('2039')?.distributed, day)
  assert.deepEqual([...state.shares.keys()], ['2039:work', '2039:legal', '2040:work', '2040:legal'])
  // The same log folded as `cella.fold_log` does: the founding's carried
  // rows, which replace the fixture's terms, distributions, shares and
  // parts, each entry by its fold, then each entry's erasures.
  await db.query('SAVEPOINT carried')
  // A scope whose log begins with this founding: none of the fixture's
  // commitments.
  await db.query(`DELETE FROM cella.commitment WHERE field LIKE 'returns.part.%'`)
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...(founding.payload.carried as object), sequences: {} }])
  await fold(logged.slice(1))
  // Held as `cella test e2e` holds a scope, by `against`.
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
