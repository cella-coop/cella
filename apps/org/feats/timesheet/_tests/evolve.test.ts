// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core and this feat, in a transaction
// rolled back after: the log folded by timesheet's SQL folds and replayed
// by its evolve gives the same entries and months, row for row, each
// commitment to an entry's minutes as the fold applies it; evolve refuses
// an entry into an approved month and an approval of a month not
// submitted, as the triggers refuse them, and an entry logged twice and a
// correction of one not there; replay starts from the rows the founding
// carried, and an erasure of a member's `payroll` data takes their
// minutes and commitments, as the folds do. Run by `cella test slice
// timesheet`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { evolve, key, replay, versions, type Settled } from '../shared/models/index.ts'

const db = new pg.Client()
const sacha = 'sacha@evolved.example'
const camille = 'camille@evolved.example'
const ids = ['990001', '990002', '990003']
const minutes = (c: string) => ({ $commit: c.repeat(32) })
let circle = ''

const at = (n: number, op: string, actor: string, date: string, payload: Record<string, unknown>): Settled => ({ n, op, actor, date, payload, v: versions })
const log = (n: number, entry: string, member: string, day: string, c: string, billable = true, note = 'Wireframes') =>
  at(n, 'timesheet:entry:log', member, day, { entry, circle, member, day, minutes: minutes(c), billable, note })
const correct = (n: number, entry: string, member: string | null, date: string, c: string) =>
  at(n, 'timesheet:entry:correct', member ?? sacha, date, { entry, minutes: member ? minutes(c) : 30, member, day: member ? '2041-01-15' : null })
const period = (n: number, verb: 'submit' | 'approve', actor: string, member: string, month: string, date: string) =>
  at(n, `timesheet:period:${verb}`, actor, date, { member, month, circle, [verb === 'submit' ? 'submitted' : 'approved']: date })

// The fixture log: three entries logged, Sacha's two in January and
// Camille's one; Sacha's first corrected, and a correction of no entry,
// which names no one; Sacha's January submitted twice, keeping its first
// day, and approved by Camille.
const fixture = (): Settled[] => [
  log(1, '990001', sacha, '2041-01-15', 'a1'),
  log(2, '990002', sacha, '2041-01-20', 'a2', false, ''),
  correct(3, '990001', sacha, '2041-01-21', 'a3'),
  correct(4, '999999', null, '2041-01-21', ''),
  log(5, '990003', camille, '2041-01-16', 'a4'),
  period(6, 'submit', sacha, sacha, '2041-01', '2041-02-01'),
  period(7, 'submit', sacha, sacha, '2041-01', '2041-02-02'),
  period(8, 'approve', camille, sacha, '2041-01', '2041-02-03'),
]

// Folds each entry by timesheet's own folds, as `cella.fold_log` does.
async function fold(entries: Settled[]) {
  for (const e of entries) {
    await db.query(`SELECT timesheet.fold_${e.op.split(':')[2]}($1)`, [{ ...e, cause: null }])
  }
}

// The entries and months the fixture's members hold, as evolve makes
// them but each entry's commitments; and each commitment to their minutes
// the fold applied, by member, entry and commitment, as `against` reads
// them.
async function folded(these = ids, members = [sacha, camille]): Promise<{ entries: Map<string, unknown>; months: Map<string, unknown>; applied: string[] }> {
  const { rows: entries } = await db.query(
    `SELECT e.circle, e.id::text AS id, e.member, e.day::text AS day, e.minutes, e.billable, e.note
     FROM timesheet.entry e WHERE e.id::text = ANY ($1) ORDER BY e.id`,
    [these],
  )
  const { rows: months } = await db.query(
    `SELECT p.circle, p.member, p.month, p.submitted::text, p.approved::text, p.approver
     FROM timesheet.period p WHERE p.member = ANY ($1) ORDER BY p.member, p.month`,
    [members],
  )
  const { rows: applied } = await db.query<{ c: string }>(
    `SELECT subject || ' ' || n || ' ' || encode(commitment, 'hex') AS c FROM cella.commitment
     WHERE field = 'timesheet.entry.minutes' AND subject = ANY ($1)`,
    [members],
  )
  return {
    entries: new Map(entries.map((r) => [r.id, r])),
    months: new Map(months.map((r) => [key(r), r])),
    applied: applied.map((r) => r.c).sort(),
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  circle = (await db.query<{ c: string }>('SELECT circle.assembly() AS c')).rows[0].c
  await fold(fixture())
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same entries and months, row for row', async () => {
  const state = replay(fixture())
  assert.deepEqual([...state.entries.keys()], ids)
  assert.deepEqual(
    [...state.entries.values()].map((t) => [t.minutes, t.committed.map((c) => c.n)]),
    [[1, [1, 3]], [1, [2]], [1, [5]]],
  )
  assert.deepEqual(
    [...state.months.values()].map((m) => [m.member, m.month, m.submitted, m.approved, m.approver]),
    [[sacha, '2041-01', '2041-02-01', '2041-02-03', camille], [camille, '2041-01', null, null, null]],
  )
  const held = await folded()
  assert.deepEqual(held.entries, new Map([...state.entries].map(([id, { committed: _, ...t }]) => [id, t])))
  assert.deepEqual(held.months, state.months)
  assert.deepEqual(held.applied, [...state.entries.values()].flatMap((t) => t.committed.map((c) => `${t.member} ${c.n} ${c.commitment}`)).sort())
})

test('evolve refuses an entry into an approved month and an approval of a month not submitted, as the triggers refuse them', async () => {
  const late = log(9, '990004', sacha, '2041-01-28', 'b1')
  const early = period(9, 'approve', sacha, camille, '2041-01', '2041-02-04')
  assert.throws(() => replay([...fixture(), late]), /the member's 2041-01 in .* was approved on 2041-02-03: it takes no new entries/)
  assert.throws(() => replay([...fixture(), early]), /the member's 2041-01 in .* is not submitted/)
  for (const [e, refusal] of [[late, /was approved on 2041-02-03: it takes no new entries/], [early, /is not submitted/]] as const) {
    await db.query('SAVEPOINT refused')
    await assert.rejects(fold([e]), refusal)
    await db.query('ROLLBACK TO SAVEPOINT refused')
  }
})

test('evolve refuses an entry logged twice, and a correction of one not there', () => {
  assert.throws(() => replay([log(1, '990005', sacha, '2041-01-15', 'c1'), log(2, '990005', sacha, '2041-01-16', 'c2')]), /entry 2 logs entry 990005, which is already there/)
  assert.throws(
    () => evolve({ entries: new Map(), months: new Map() }, { type: 'corrected', n: 9, entry: '990006', member: sacha, minutes: minutes('c3') }),
    /entry 9 corrects entry 990006, which no log made/,
  )
})

test('replay starts from the rows the founding carried, and an erasure of a member\'s payroll data takes their minutes and commitments, as the folds do', async () => {
  const row = { circle, id: 990007, member: sacha, day: '2041-01-10', minutes: minutes('d1'), billable: true, note: 'Carried', body: null }
  const month = { circle, member: sacha, month: '2041-01', submitted: null, approved: null, approver: null }
  const founding = at(1, 'membership-motion:scope:found', sacha, '2041-01-10', {
    carried: { tables: [{ table: 'timesheet.entry', rows: [row] }, { table: 'timesheet.period', rows: [month] }] },
  })
  const carried = replay([founding, log(2, '990008', sacha, '2041-01-12', 'd2')])
  const { body: _, ...held } = row
  assert.deepEqual(carried.entries.get('990007'), { ...held, id: '990007', minutes: null, committed: [{ commitment: 'd1'.repeat(32), n: 1 }] })
  assert.deepEqual(carried.months.get(key(month)), month)
  const erasure = at(3, 'person:person:forget', sacha, '2041-01-13', { $erasure: { subject: sacha, erased: ['payroll'] } })
  const state = replay([founding, log(2, '990008', sacha, '2041-01-12', 'd2'), erasure, correct(4, '990008', sacha, '2041-01-14', 'd3')])
  assert.deepEqual([...state.entries.values()].map((t) => [t.id, t.minutes, t.committed.map((c) => c.n)]), [['990007', null, []], ['990008', null, [4]]])

  // The same log folded as `cella.fold_log` does: the founding's carried
  // rows, each action by timesheet's own fold, then each entry's
  // erasures; Dana's, so the fixture's months stand apart.
  const dana = 'dana@evolved.example'
  const theirs = <T extends { member: string }>(r: T) => ({ ...r, member: dana })
  const danas = at(1, 'membership-motion:scope:found', dana, '2041-01-10', {
    carried: { tables: [{ table: 'timesheet.entry', rows: [theirs(row)] }, { table: 'timesheet.period', rows: [theirs(month)] }], sequences: {} },
  })
  const forgotten = at(3, 'person:person:forget', dana, '2041-01-13', { $erasure: { subject: dana, erased: ['payroll'] } })
  const theirLog = [danas, log(2, '990008', dana, '2041-01-12', 'd2'), forgotten, correct(4, '990008', dana, '2041-01-14', 'd3')]
  const replayed = replay(theirLog)
  await db.query('SAVEPOINT carried')
  for (const e of theirLog) {
    if (e.n === 1) await db.query('SELECT cella.fold_carried($1, $2)', [e.n, e.payload.carried])
    else if (e.op.startsWith('timesheet:')) await fold([e])
    await db.query('SELECT cella.fold_erasures($1, $2)', [e.n, e.payload])
  }
  const sql = await folded(['990007', '990008'], [dana])
  assert.deepEqual(sql.entries, new Map([...replayed.entries].map(([id, { committed: _, ...t }]) => [id, t])))
  assert.deepEqual(sql.months, replayed.months)
  assert.deepEqual(sql.applied, [...replayed.entries.values()].flatMap((t) => t.committed.map((c) => `${t.member} ${c.n} ${c.commitment}`)).sort())
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
