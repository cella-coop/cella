// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core and this feat, unseeded, in a
// transaction rolled back after: the log folded by employment's SQL fold
// and replayed by its evolve gives the same workers, row for row, each
// name's commitment as the fold applies it; evolve refuses a hire of a
// worker there and the contracts `employment.worker` refuses, as its
// checks refuse them; replay starts from the workers the founding
// carried, and an erasure of a worker's payroll data takes their name's
// commitment, as the folds do. Run by `cella test slice employment`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { evolve, replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()
const camille = 'camille@evolved.example'
const sacha = 'sacha@evolved.example'
const noor = 'noor@evolved.example'
const hex = (c: string) => ({ $commit: c.repeat(64) })

const entry = (n: number, op: string, payload: Record<string, unknown>, date = '2041-02-03'): Entry => ({ n, op, actor: camille, date, payload, v: versions })
const hire = (n: number, worker: string, terms: Record<string, unknown>, date?: string) =>
  entry(n, 'employment:worker:hire', { worker, job: 'developer', contract: 'permanent', start: '2041-03-01', until: null, minutes: 2100, hired: date ?? '2041-02-03', key: 'ab'.repeat(32), name: hex('1'), ...terms }, date)
const erase = (n: number, worker: string) => entry(n, 'person:person:erase', { person: worker, $erasure: { subject: worker, erased: ['payroll'], restricted: [] } })

// The fixture log: a permanent hire, who works in Web; a fixed-term one,
// on a later day, part time; another feat's entry, which changes no
// worker; and the first's leaving, which ends their circle membership of
// Web the day after their last.
const log = (): Entry[] => [
  hire(1, sacha, { working: 'web', members: { joined: [{ seat: 41, circle: 'web', member: sacha }] } }),
  hire(2, noor, { job: 'designer', contract: 'fixed-term', start: '2041-04-01', until: '2041-09-30', minutes: 1680, name: hex('2') }, '2041-02-10'),
  entry(3, 'contact:contact:archive', { contact: 'evolved-mill', fields: ['archived'], values: { archived: true } }),
  entry(4, 'employment:worker:end', { worker: sacha, until: '2041-06-30', members: { parted: [{ seat: 41, until: '2041-07-01' }] } }, '2041-06-15'),
]

// Folds each of employment's entries by its own fold, as `cella.fold_log`
// does, then each entry's erasures.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === 'employment:worker:hire') {
      await db.query('SELECT employment.fold_hire($1)', [{ ...e, cause: null }])
    }
    if (e.op === 'employment:worker:end') {
      await db.query('SELECT employment.fold_end($1)', [{ ...e, cause: null }])
    }
    await db.query('SELECT cella.fold_erasures($1, $2)', [e.n, e.payload])
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await fold(log())
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL fold and replayed by evolve gives the same workers, row for row, each name\'s commitment as the fold applied it', async () => {
  const state = replay(log())
  assert.deepEqual([...state.keys()].sort(), [noor, sacha])
  const n = state.get(noor)
  assert.deepEqual([n?.contract, n?.until, n?.minutes, n?.hired, n?.name?.n], ['fixed-term', '2041-09-30', 1680, '2041-02-10', 2])
  const s = state.get(sacha)
  assert.deepEqual([s?.until, s?.membership], ['2041-06-30', 41])
  assert.deepEqual(await against(db, state), [])
  const { rows } = await db.query(`SELECT circle, person, to_char(since, 'YYYY-MM-DD') AS since, to_char(until, 'YYYY-MM-DD') AS until FROM circle.member WHERE id = 41`)
  assert.deepEqual(rows, [{ circle: 'web', person: sacha, since: '2041-02-03', until: '2041-07-01' }], 'core folds the circle membership the hire made and the leaving ended')
})

test('evolve refuses a hire of a worker there and the contracts the worker table refuses', () => {
  assert.throws(() => replay([...log(), hire(4, sacha, {})]), /entry 4 hires sacha@evolved\.example, who is already a worker/)
  assert.throws(() => replay([hire(4, sacha, { job: '' })]), /entry 4 hires sacha@evolved\.example to no job/)
  assert.throws(() => replay([hire(4, sacha, { contract: 'casual' })]), /on a contract, casual, which no worker holds/)
  assert.throws(() => replay([hire(4, sacha, { contract: 'fixed-term', until: '2041-02-28' })]), /ending 2041-02-28, before it starts on 2041-03-01/)
  assert.throws(() => replay([hire(4, sacha, { contract: 'apprenticeship' })]), /on a contract, apprenticeship, naming no last day/)
  assert.throws(() => replay([hire(4, sacha, { minutes: 49 * 60 })]), /for 2940 minutes a week/)
  assert.throws(() => evolve(null, { type: 'erased', n: 9, worker: 'nobody@evolved.example' }), /entry 9 has nobody@evolved\.example erased, who is not a worker/)
  assert.throws(() => evolve(null, { type: 'left', n: 9, worker: 'nobody@evolved.example', until: '2041-06-30' }), /entry 9 ends the contract of nobody@evolved\.example, who is not a worker/)
  assert.throws(() => replay([hire(4, sacha, {}), entry(5, 'employment:worker:end', { worker: sacha, until: '2041-02-28' })]), /ending 2041-02-28, before it starts on 2041-03-01/)
})

test('replay starts from the workers the founding carried, and an erasure of a worker\'s payroll data takes their name\'s commitment, as the folds do', async () => {
  const circle = (await db.query<{ c: string }>('SELECT circle.assembly() AS c')).rows[0].c
  const row = { circle, address: camille, name: hex('3'), job: 'manager', contract: 'permanent', start: '2021-03-01', until: null, minutes: 2100, hired: '2021-02-15', membership: null }
  const founding = entry(1, 'membership-motion:scope:found', { carried: { tables: [{ table: 'employment.worker', rows: [row] }] } })
  const logged = [founding, hire(2, sacha, {}), erase(3, camille)]
  const state = replay(logged)
  const { circle: _, ...held } = row
  assert.deepEqual(state.get(camille), { ...held, name: { commitment: null, n: 1 } })
  assert.deepEqual(state.get(sacha)?.name, { commitment: '1'.repeat(64), n: 2 })
  // The same log folded as `cella.fold_log` does: the founding's carried
  // rows, each of employment's entries by its own fold, then each entry's
  // erasures.
  await db.query('SAVEPOINT carried')
  // A scope whose log begins with this founding: none of the fixture's
  // workers or commitments.
  await db.query('DELETE FROM employment.worker')
  await db.query(`DELETE FROM cella.commitment WHERE field = 'employment.worker.name'`)
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...(founding.payload.carried as object), sequences: {} }])
  await fold(logged.slice(1))
  // Held as `cella test e2e` holds a scope, by `against`.
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
