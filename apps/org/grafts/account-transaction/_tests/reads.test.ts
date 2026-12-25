// The trial balance reads each end as its reader, on a database holding
// the app's core, the account and transaction feats and this graft: it
// reads the chart and the journal through their published queries, so a
// member reads her own capital account and the line on it, and not the
// bank's account the coop holds, which she reads in no circle; and one
// who reads neither reads no row of either. A dry run, which reads as its
// reader, is judged by its entry's own date, never read back from the
// journal its reader may not read. The slice's other tests share
// the database, so this one keeps to accounts and a month of its own.
// Run by `cella test slice account-transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const ana = 'ana@test.example'
const bob = 'bob@test.example'

// The trial balance's rows of this test's accounts, as `actor` reads
// them on the app's role.
async function balance(actor: string) {
  await db.query('BEGIN')
  await db.query('SET LOCAL ROLE cella_app')
  await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
  const { rows } = await db.query<{ code: string; balance: string }>(
    `SELECT code, balance FROM account_transaction.balance WHERE code IN ('1019', '10191', '5129') ORDER BY code`,
  )
  await db.query('COMMIT')
  return rows.map((r) => [r.code, Number(r.balance)])
}

before(async () => {
  await db.connect()
  await db.query(
    `INSERT INTO account.account (code, label, kind, parent, holder) VALUES
       ('1019', 'Members'' capital', 'equity', NULL, NULL), ('10191', 'Capital: Ana', 'equity', '1019', $1), ('5129', 'Second bank', 'asset', NULL, NULL)`,
    [ana],
  )
  await db.query(`INSERT INTO account.period (month) VALUES ('2027-03')`)
  await db.query('BEGIN')
  const { rows } = await db.query<{ id: string }>(`INSERT INTO transaction.entry (date, label) VALUES ('2027-03-02', 'slice') RETURNING id`)
  await db.query(
    `INSERT INTO transaction.line (entry, n, account, side, amount) VALUES
       ($1, 1, '5129', 'debit', cella.amount(500_00)), ($1, 2, '10191', 'credit', cella.amount(500_00))`,
    [rows[0].id],
  )
  await db.query('COMMIT')
})

after(async () => {
  await db.end()
})

test('the trial balance reads each account and its lines as its reader: Ana her own capital and not the bank, Bob neither', async () => {
  const whole = (await db.query<{ code: string; balance: string }>(
    `SELECT code, balance FROM account_transaction.balance WHERE code IN ('1019', '10191', '5129') ORDER BY code`,
  )).rows.map((r) => [r.code, Number(r.balance)])
  assert.deepEqual(whole, [['1019', 0], ['10191', -500_00], ['5129', 500_00]], 'read whole, every account and its line')
  assert.deepEqual(await balance(ana), [['10191', -500_00]], 'Ana reads her own capital account and its line, and neither the coop\'s parent account nor its bank')
  assert.deepEqual(await balance(bob), [], 'Bob, in no circle and holding nothing, reads no row of either')
})

// An entry posted as a dry run posts it, unsigned, as `actor` reads, on
// the app's role in a transaction `cella.rehearse` opens, then rolls it
// back: its lines go in before the deferred balance is judged, so what
// refuses it here is a check run as each row is inserted. A stub
// authority stands in for core's: `actor` reads, by `read`, every circle,
// so the months and the chart, and holds no power that reads the
// journal by a circle. Answers whether the actor read their entry before
// its lines, which open it to whoever reads one of them, and the
// refusal, if any.
async function rehearsed(actor: string, date: string): Promise<{ read: number; refused?: string }> {
  await db.query('BEGIN')
  try {
    await db.query(
      `CREATE FUNCTION pg_temp.everywhere(actor text, power text, day date) RETURNS text[]
       LANGUAGE sql STABLE RETURN CASE WHEN power = 'read' THEN ARRAY(SELECT id FROM circle.circle) ELSE '{}' END`,
    )
    await db.query(`UPDATE cella.authority SET covered = 'pg_temp.everywhere(text, text, date)'::regprocedure`)
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    await db.query(`SELECT cella.rehearse('transaction:transaction:post', $1, decode(repeat('ab', 32), 'hex'))`, [actor])
    await db.query(`INSERT INTO transaction.entry (date, label) VALUES ($1, 'dry')`, [date])
    const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM transaction.entries WHERE label = 'dry'`)
    await db.query(
      `INSERT INTO transaction.line (entry, n, account, side, amount)
       SELECT 'je-' || lpad(j.last::text, greatest(4, length(j.last::text)), '0'), x.n, x.account, x.side, cella.amount(70_00)
       FROM transaction.journal j, (VALUES (1, '5129', 'debit'), (2, '1019', 'credit')) x (n, account, side)`,
    )
    return { read: rows[0].n }
  } catch (e) {
    assert.equal((e as { code?: string }).code, '09000', (e as Error).message)
    return { read: 0, refused: (e as Error).message }
  } finally {
    await db.query('ROLLBACK')
  }
}

test('a dry run by a reader who reads no entry of the journal before its lines is judged by its entry\'s own date: it posts into an open month and is refused in none, as its signed write would be', async () => {
  const carol = 'carol@test.example'
  assert.deepEqual(await rehearsed(carol, '2027-03-09'), { read: 0 }, 'Carol reads the month and the chart, not the entry she posts before its lines, and the period check passes it')
  const none = await rehearsed(carol, '2027-09-09')
  assert.match(none.refused ?? '', /^je-\d+ is dated 2027-09-09, in no period of the books$/)
})
