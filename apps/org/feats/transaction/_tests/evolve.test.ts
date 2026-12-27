// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core and this feat, unseeded, in a
// transaction rolled back after, the journal emptied in it first: the
// log folded by transaction's SQL folds and replayed by its evolve gives
// the same entries and lines, the same counter and each commitment to a
// person's figure as the fold applies it, a graft's posting among them;
// evolve refuses an id not the journal's next, an entry that does not
// balance, one in another currency than the base, a correction of an
// entry not there and a posting with no lines, as the folds and triggers
// refuse them; replay starts from the journal the founding carried, and
// an erasure of a person's books data takes their commitments, as the
// folds do. Run by `cella test slice transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { replay, versions, type Logged, type Posting } from '../shared/models/index.ts'

const db = new pg.Client()
const sacha = 'sacha@evolved.example'
const hex = (c: string) => ({ $commit: c.repeat(64) })
let base = ''

const entry = (n: number, op: string, payload: Record<string, unknown>): Logged => ({ n, op, actor: sacha, date: '2041-02-03', payload, v: versions })
const line = (account: string, side: 'debit' | 'credit', cents: unknown, person?: string) => ({ account, side, cents, ...(person ? { person } : {}) })
const supplies = { date: '2041-02-03', label: 'Supplies', lines: [line('606', 'debit', 12_00), line('401', 'credit', 12_00)] }
const post = (n: number, id: string, posting: Record<string, unknown> = supplies) => entry(n, 'transaction:transaction:post', { entry: id, amount: 12_00, ...posting })
// A member's draw, which the account-membership-transaction graft posts
// by `transaction.fold_record`: their figure, on both sides, as its
// commitment.
const draw = (n: number, id: string, c: string) =>
  entry(n, 'account:account:draw', {
    member: sacha, entry: id, amount: hex(c),
    posting: { date: '2041-02-04', label: 'Draw', lines: [line('455', 'debit', hex(c), sacha), line('512', 'credit', hex(c), sacha)] },
  })
// What a graft's write posted, as `_e2e/fold.ts` reads it for the e2e.
const posted: Posting = (e) => (e.op === 'account:account:draw' ? { entry: String(e.payload.entry), posting: e.payload.posting as Record<string, unknown> } : null)

// The fixture log: supplies posted; a supplier paid; a member's draw,
// a graft's; the supplies corrected; a body's save, which posts nothing.
const log = (): Logged[] => [
  post(1, 'je-0001'),
  entry(2, 'transaction:transaction:pay', { entry: 'je-0002', amount: 12_00, date: '2041-02-03', label: 'Paid', lines: [line('401', 'debit', 12_00), line('512', 'credit', 12_00)] }),
  draw(3, 'je-0003', '1'),
  entry(4, 'transaction:transaction:adjust', {
    entry: 'je-0004', amount: 2_00, corrects: 'je-0001', base: null, date: '2041-02-05', label: 'Supplies, corrected', currency: 'EUR',
    lines: [line('606', 'debit', 2_00), line('401', 'credit', 2_00)],
  }),
  entry(5, 'transaction:body:save', { transaction: 'je-0001', snapshot: hex('0') }),
]

// Folds each entry as `cella.fold_log` does: this feat's own by its fold,
// a graft's posting by `transaction.fold_record`, which its fold calls,
// then the entry's erasures; the journal's deferred check run at its end.
async function fold(entries: Logged[]) {
  await db.query(`SELECT set_config('cella.folding', 'on', true)`)
  for (const e of entries) {
    if (['transaction:transaction:post', 'transaction:transaction:pay', 'transaction:transaction:adjust'].includes(e.op)) {
      await db.query('SELECT transaction.fold_post($1)', [{ ...e, cause: null }])
    }
    const p = posted(e)
    if (p) {
      await db.query('SELECT transaction.fold_record($1, $2, $3)', [e.n, p.entry, p.posting])
    }
    await db.query('SELECT cella.fold_erasures($1, $2)', [e.n, e.payload])
    await db.query('SET CONSTRAINTS ALL IMMEDIATE')
    await db.query('SET CONSTRAINTS ALL DEFERRED')
  }
}

// The journal emptied, as a scope's whose log has not begun.
async function empty() {
  await db.query(`SET LOCAL session_replication_role = replica`)
  await db.query('DELETE FROM transaction.line')
  await db.query('DELETE FROM transaction.entry')
  await db.query('UPDATE transaction.journal SET last = 0')
  await db.query(`DELETE FROM cella.commitment WHERE field = 'transaction.line.amount'`)
  await db.query(`SET LOCAL session_replication_role = origin`)
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  base = (await db.query<{ b: string }>('SELECT cella.base() AS b')).rows[0].b
  await empty()
  await fold(log())
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same journal, entry by entry, each commitment as the fold applied it', async () => {
  const state = replay(log(), base, posted)
  assert.deepEqual([...state.entries.keys()], ['je-0001', 'je-0002', 'je-0003', 'je-0004'])
  assert.equal(state.last, 4)
  assert.equal(state.entries.get('je-0004')?.corrects, 'je-0001')
  assert.deepEqual(state.entries.get('je-0003')?.lines.map((l) => l.amount), [{ commitment: '1'.repeat(64), n: 3 }, { commitment: '1'.repeat(64), n: 3 }])
  assert.deepEqual(state.commitments, [{ subject: sacha, n: 3, commitment: '1'.repeat(64) }])
  assert.deepEqual(await against(db, state), [])
})

test('evolve refuses an id not the next, an entry that does not balance, another currency, a correction of nothing and no lines', () => {
  assert.throws(() => replay([...log(), post(6, 'je-0009')], base, posted), /entry 6 posts je-0009, which is not the journal's next entry, je-0005/)
  assert.throws(() => replay([...log(), post(6, 'je-0005', { ...supplies, lines: [line('606', 'debit', 12_00), line('401', 'credit', 11_00)] })], base, posted), /je-0005, which does not balance: 2 lines debit 1200 and credit 1100/)
  assert.throws(() => replay([...log(), post(6, 'je-0005', { ...supplies, currency: 'XTS' })], base, posted), /je-0005 in XTS: the journal is kept in the coop's base/)
  assert.throws(() => replay([...log(), entry(6, 'transaction:transaction:adjust', { entry: 'je-0005', corrects: 'je-0042', ...supplies })], base, posted), /correcting je-0042, which the journal does not hold/)
  assert.throws(() => replay([...log(), post(6, 'je-0005', { date: '2041-02-03', label: 'Nothing' })], base, posted), /keeps no label and lines for je-0005/)
})

test('replay starts from the journal the founding carried, and an erasure of a person\'s books data takes their commitments, as the folds do', async () => {
  const circle = (await db.query<{ c: string }>('SELECT circle.assembly() AS c')).rows[0].c
  const carried = {
    tables: [
      { table: 'transaction.entry', rows: [{ circle, id: 'je-0007', date: '2041-01-31', label: 'Carried draw', corrects: null, receipt: null, currency: base, body: null }] },
      {
        table: 'transaction.line',
        rows: [
          { circle, entry: 'je-0007', n: 1, account: '455', side: 'debit', amount: hex('2'), person: sacha },
          { circle, entry: 'je-0007', n: 2, account: '512', side: 'credit', amount: hex('2'), person: sacha },
        ],
      },
      { table: 'transaction.journal', rows: [{ one: true, last: 7 }] },
    ],
  }
  const founding = entry(1, 'membership-motion:scope:found', { carried })
  const erasure = entry(4, 'membership:member:erase', { erasure: { $erasure: { subject: sacha, erased: ['books'], restricted: [] } } })
  const logged = [founding, post(2, 'je-0008'), draw(3, 'je-0009', '3'), erasure]
  const state = replay(logged, base, posted)
  assert.deepEqual([...state.entries.keys()], ['je-0007', 'je-0008', 'je-0009'])
  assert.equal(state.last, 9)
  assert.deepEqual(state.entries.get('je-0007')?.lines.map((l) => l.amount), [{ commitment: null, n: 1 }, { commitment: null, n: 1 }])
  assert.deepEqual(state.commitments, [])
  // The same log folded as `cella.fold_log` does: the founding's carried
  // rows, each entry by its fold, then each entry's erasures.
  await db.query('SAVEPOINT carried')
  await empty()
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...carried, sequences: {} }])
  await fold(logged.slice(1))
  // Held as `cella test e2e` holds a scope, by `against`.
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
