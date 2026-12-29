// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core, the account and transaction
// feats and this graft, in a transaction rolled back after: the log
// folded by account-transaction's SQL fold and replayed by its evolve
// makes the same carries, each entry in the journal on its date and each
// account it opened in the chart, of its class's kind, another slice's
// entry carrying nothing; a carry folded on another date differs; and
// evolve refuses an entry carried twice. Run by `cella test slice
// account-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { opening, posting, replay, versions, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()

const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: 'julien@evolved.example', date: '2041-03-01', payload, v: versions })
// The next id is read under the counter's lock, so a sibling test file's
// post waits for this file's rollback rather than taking the number.
const next = async (k = 1) => (await db.query<{ id: string }>(`SELECT 'je-' || lpad((last + $1)::text, 4, '0') AS id FROM transaction.journal FOR UPDATE`, [k])).rows[0].id

const carried = (id: string, date: string, code: string, opened: string[]) => ({
  entry: id,
  date,
  label: `Carried over: ${code}`,
  lines: [
    { account: code, side: 'debit', cents: 45_00 },
    { account: '401', side: 'credit', cents: 45_00 },
  ],
  accounts: [
    { code, label: `Account ${code}` },
    { code: '401', label: 'Never relabelled' },
  ],
  opened,
})

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`INSERT INTO account.period (month) VALUES ('2041-02') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO account.account (code, label, kind) VALUES ('401', 'Suppliers', 'liability'), ('606', 'Supplies', 'expense') ON CONFLICT DO NOTHING`)
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL fold and replayed by evolve makes the same carries', async () => {
  const [a, b] = [await next(1), await next(2)]
  const log = [
    entry(1, 'account-transaction:entry:carry', carried(a, '2041-02-27', '6063', ['6063'])),
    entry(2, 'account-transaction:entry:carry', carried(b, '2041-02-28', '6063', [])),
    entry(3, 'account:period:open', { month: '2041-03' }),
  ]
  await db.query('SAVEPOINT logged')
  for (const e of log.filter((e) => e.op === 'account-transaction:entry:carry')) {
    await db.query('SELECT account_transaction.fold_carry($1)', [{ ...e, cause: null }])
  }
  const state = replay(log)
  assert.deepEqual([...state.values()], [
    { entry: a, date: '2041-02-27', opened: ['6063'] },
    { entry: b, date: '2041-02-28', opened: [] },
  ])
  assert.deepEqual(opening(log[0]), [{ code: '6063', label: 'Account 6063' }, { code: '401', label: 'Never relabelled' }])
  assert.deepEqual(posting(log[1]), { entry: b, posting: log[1].payload })
  assert.equal(opening(log[2]), null)
  assert.deepEqual(await against(db, state), [])
  const moved = new Map(state).set(b, { entry: b, date: '2041-02-01', opened: ['6069'] })
  assert.deepEqual(await against(db, moved, [b]), [
    `carry ${b}: evolved on 2041-02-01, folded on 2041-02-28`,
    `carry ${b}: evolved opening 6069, and not folded into the chart`,
  ])
  await db.query('ROLLBACK TO SAVEPOINT logged')
})

test('evolve refuses an entry carried twice', () => {
  const once = entry(1, 'account-transaction:entry:carry', carried('je-9311', '2041-02-27', '6063', ['6063']))
  assert.throws(() => replay([once, { ...once, n: 2 }]), /entry 2 carries je-9311 over, which is carried already/)
})
