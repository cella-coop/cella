// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core, the returns and transaction
// feats and this graft, in a transaction rolled back after: the log
// folded by returns-transaction's SQL fold and replayed by its evolve
// links the same entries to the same distributions, row for row, another
// slice's entry linking nothing; evolve refuses, as the fold does, a
// distribution keeping no posting, and a distribution posted twice, as
// the table's keys do; replay starts from the links the founding
// carried. Run by `cella test slice returns-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()

const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: 'julien@evolved.example', date: '2041-03-02', payload, v: versions })
// The next id is read under the counter's lock, so a sibling test file's
// post waits for this file's rollback rather than taking the number.
const next = async (k = 1) => (await db.query<{ id: string }>(`SELECT 'je-' || lpad((last + $1)::text, 4, '0') AS id FROM transaction.journal FOR UPDATE`, [k])).rows[0].id

const split = (year: string) => ({ date: '2041-03-02', label: `Distribution of the ${year} surplus`, lines: [
  { account: '120', side: 'debit', cents: 500_00 }, { account: '424', side: 'credit', cents: 500_00 },
] })

// Folds each of returns-transaction's entries by its own fold, as
// `cella.fold_log` does.
async function fold(entries: Entry[]) {
  for (const e of entries) {
    if (e.op === 'returns:distribution:distribute') {
      await db.query('SELECT returns_transaction.fold_distribute($1)', [{ ...e, cause: null }])
    }
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL fold and replayed by evolve links the same entries, row for row', async () => {
  const [a, b] = [await next(1), await next(2)]
  const log = [
    entry(1, 'returns:distribution:distribute', { distribution: '9301', motion: 'mo-9301', entry: a, posting: split('9301') }),
    entry(2, 'returns:distribution:approve', { distribution: '9302' }),
    entry(3, 'returns:distribution:distribute', { distribution: '9302', motion: 'mo-9302', entry: b, posting: split('9302') }),
  ]
  await db.query('SAVEPOINT logged')
  await fold(log)
  const state = replay(log)
  assert.deepEqual([...state.values()], [
    { distribution: '9301', entry: a },
    { distribution: '9302', entry: b },
  ])
  assert.deepEqual(await against(db, state, [...state.keys()]), [])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('evolve refuses a distribution keeping no posting, and one posted twice', () => {
  assert.throws(() => replay([entry(1, 'returns:distribution:distribute', { distribution: '9311', entry: 'je-9311' })]), /entry 1 keeps no posting of 9311/)
  const once = entry(1, 'returns:distribution:distribute', { distribution: '9312', entry: 'je-9312', posting: split('9312') })
  assert.throws(() => replay([once, { ...once, n: 2, payload: { ...once.payload, entry: 'je-9313' } }]), /entry 2 links 9312 to je-9313, and je-9312 posted it already/)
})

test('replay starts from the links the founding carried', async () => {
  const { circle } = (await db.query<{ circle: string }>('SELECT circle.assembly() AS circle')).rows[0]
  const carried = { tables: [{ table: 'returns_transaction.distribution', rows: [{ circle, distribution: '9401', entry: 'je-9401' }] }] }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const booked = await next()
  const logged = [founding, entry(2, 'returns:distribution:distribute', { distribution: '9402', motion: 'mo-9402', entry: booked, posting: split('9402') })]
  const state = replay(logged)
  assert.deepEqual([...state.keys()], ['9401', '9402'])
  await db.query('SAVEPOINT carried')
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  assert.deepEqual(await against(db, state, [...state.keys()]), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
