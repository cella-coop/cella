// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core and this feat, in a transaction
// rolled back after: the log folded by payslip's SQL folds and replayed
// by its evolve gives the same runs and payslips and the same figures'
// commitments, row for row, the founding's carried among them, an
// erasure of a member's pay taking theirs from both; evolve refuses what
// the triggers refuse, a second run of a month, a second approval and a
// payment of a run not approved, and an event on a run not there. Run by
// `cella test slice payslip`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { base } from '@cella/org-db'
import { evolve, replay as replayed, versions, type Entry } from '../shared/models/index.ts'
import { against } from '../server/drivers/pg/replay.ts'

const db = new pg.Client()
const replay = (entries: Entry[]) => replayed(entries, base)
const sofia = 'sofia@evolved.example'
const lea = 'lea@evolved.example'
const julien = 'julien@evolved.example'
const camille = 'camille@evolved.example'
const months = ['2041-01', '2041-02', '2041-03']
const figures = ['gross', 'employee', 'employer', 'net']
let circle = ''

// A figure's commitment, distinct by entry, member and figure.
const commit = (s: string) => ({ $commit: s.padStart(4, '0').repeat(16) })
const committed = (n: number, m: number) => Object.fromEntries(figures.map((f, i) => [f, commit(`${n}${m}${i}`)]))

const entry = (n: number, op: string, payload: Record<string, unknown>, actor = julien, date = '2041-02-25'): Entry => ({ n, op, actor, date, payload, v: versions })
// A run's generate; with no currency, its figures name none.
const generate = (n: number, month: string, date: string, currency: string | null = 'EUR') =>
  entry(n, 'payslip:run:generate', {
    month, day: date, payslips: 2, gross: 500_000, currency: currency ?? base,
    figures: [{ member: sofia, ...(currency ? { currency } : {}), ...committed(n, 1) }, { member: lea, ...(currency ? { currency } : {}), ...committed(n, 2) }],
  }, julien, date)
const act = (n: number, verb: string, month: string, actor: string, date: string) => entry(n, `payslip:run:${verb}`, { month, day: date }, actor, date)

// The fixture log: a founding carrying January's run, approved and paid,
// with Sofia's and Léa's payslips; February's prepared, approved and
// paid; March's prepared, its payslips in the coop's base, which its
// figures do not name; a body's save, which changes no run's row; then
// Sofia's pay erased.
const log = (): Entry[] => [
  entry(1, 'membership-motion:scope:found', {
    carried: {
      tables: [
        { table: 'payslip.run', rows: [{ circle, month: '2041-01', generated: '2041-01-25', approved: '2041-01-26', approver: camille, paid: '2041-01-28' }] },
        {
          table: 'payslip.payslip',
          rows: [
            { circle, month: '2041-01', member: lea, minutes: null, currency: 'EUR', ...committed(1, 2), body: null },
            { circle, month: '2041-01', member: sofia, minutes: null, currency: 'EUR', ...committed(1, 1), body: null },
          ],
        },
      ],
      sequences: {},
    },
  }, julien, '2041-02-01'),
  generate(2, '2041-02', '2041-02-25'),
  act(3, 'approve', '2041-02', camille, '2041-02-26'),
  act(4, 'pay', '2041-02', julien, '2041-02-28'),
  generate(5, '2041-03', '2041-03-25', null),
  { n: 6, op: 'payslip:body:save', actor: julien, date: '2041-03-26', payload: { payslip: `2041-03~${lea}`, snapshot: '', contributors: [julien] }, v: versions },
  entry(7, 'person:person:erase', { person: sofia, $erasure: { subject: sofia, erased: ['payroll'] } }, sofia, '2041-03-27'),
]

// Folds each entry as `cella.fold_log` does: the founding's carried rows,
// a run's action by payslip's own fold, then each entry's erasures; a
// body's save, which a fold of its own sets apart, left out.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.n === 1) {
      await db.query('SELECT cella.fold_carried($1, $2)', [e.n, e.payload.carried])
    }
    if (e.op.startsWith('payslip:run:')) {
      await db.query(`SELECT payslip.fold_${e.op.split(':')[2]}($1)`, [{ ...e, cause: null }])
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

test('a log folded by the SQL folds and replayed by evolve gives the same runs, payslips and commitments, row for row, the founding\'s carried among them', async () => {
  const state = replay(log().slice(0, -1))
  assert.deepEqual([...state.keys()].sort(), months)
  assert.deepEqual(
    months.map((m) => [state.get(m)?.approved, state.get(m)?.approver, state.get(m)?.paid]),
    [['2041-01-26', camille, '2041-01-28'], ['2041-02-26', camille, '2041-02-28'], [null, null, null]],
  )
  assert.deepEqual(state.get('2041-01')?.payslips.find((p) => p.member === sofia)?.gross, { commitment: commit('110').$commit, n: 1 })
  const march = log().find((e) => e.n === 5)?.payload.figures as Record<string, unknown>[]
  assert.deepEqual(march.map((f) => 'currency' in f), [false, false], "March's figures name no currency")
  assert.deepEqual(state.get('2041-03')?.payslips.map((p) => p.currency), [base, base])
  assert.deepEqual(await against(db, state, months), [])
})

test('an erasure of a member\'s pay takes their figures\' commitments from both, the carried and the generated, and leaves another\'s', async () => {
  await fold(log().slice(-1))
  const state = replay(log())
  for (const m of months) {
    const slips = state.get(m)?.payslips ?? []
    assert.deepEqual(figures.map((f) => slips.find((p) => p.member === sofia)?.[f as 'gross'].commitment), [null, null, null, null], `the erasure took Sofia's ${m}`)
    assert.ok(slips.find((p) => p.member === lea)?.net.commitment, `Léa's ${m} stays`)
  }
  assert.deepEqual(await against(db, state, months), [])
})

test('evolve refuses what the triggers refuse: a second run of a month, a second approval, and a payment of a run not approved', async () => {
  const refused = [
    [generate(8, '2041-02', '2041-03-28'), /entry 8 prepares 2041-02's run, which was prepared on 2041-02-25/, /2041-02 run was prepared/],
    [act(8, 'approve', '2041-02', camille, '2041-03-28'), /entry 8 approves 2041-02's run, which was approved on 2041-02-26/, /2041-02 run was approved/],
    [act(8, 'pay', '2041-03', julien, '2041-03-28'), /entry 8 pays 2041-03's run, which is not approved/, /2041-03 run is not approved/],
  ] as const
  for (const [e, evolving, folding] of refused) {
    assert.throws(() => replay([...log(), e]), evolving)
    await db.query('SAVEPOINT refused')
    await assert.rejects(fold([e]), folding)
    await db.query('ROLLBACK TO SAVEPOINT refused')
  }
})

test('evolve refuses an event on a run no generation made', () => {
  assert.throws(() => evolve(null, { type: 'paid', n: 9, month: '2041-04', day: '2041-04-28' }), /entry 9 has 2041-04's run paid, which no generation made/)
})
