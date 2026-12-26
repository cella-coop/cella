// The journal alone, on a database holding only the app's core and this
// feat: entries balance, ids are gapless, nothing posted changes, a payment
// is exactly one, a correction names its base, and the journal lists its
// latest entry first by its number; each write's payload folds into the
// journal it wrote (`server/drivers/pg/009-folds.sql`); an entry posting a
// line to an account its poster cannot read balances in a dry run as in
// the write, and a dry run's refusal names no sum; and a person's line is logged as
// its commitment and folds with no amount, which no write but a fold
// leaves it; and its postings append the entry evolve made, refusing a
// correction of nothing at its load and an append over a moved journal.
// Run by `cella test slice transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { ordered, type Write } from '@cella/org-db'
import { adjusting, journal as listed, logged, paying, posting, slice } from '@cella/org-transaction/api'

const db = new pg.Client()

// Who reads, on the app's role as the server connects: the rows a query
// returns read as `actor`, or as no one. A stub authority stands in for
// core's, which says who holds a power by seats this test does not make.
const app = new pg.Client({ user: 'cella_app' })
const reading = async (actor: string | null, sql: string, values: unknown[] = []) => {
  await app.query(`SELECT set_config('cella.actor', $1, false)`, [actor ?? ''])
  return (await app.query(sql, values)).rows
}

type Line = { account: string; side: 'debit' | 'credit'; cents: number }

// Posts an entry in its own transaction, as a write would, returning its id
// or the reason it was refused.
async function post(lines: Line[], corrects: string | null = null, receipt: number | null = null): Promise<{ id?: string; refused?: string }> {
  await db.query('BEGIN')
  try {
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO transaction.entry (date, label, corrects, receipt) VALUES ('2026-10-24', 'slice', $1, $2) RETURNING id`,
      [corrects, receipt],
    )
    const id = rows[0].id
    for (const [i, l] of lines.entries()) {
      await db.query(
        'INSERT INTO transaction.line (entry, n, account, side, amount) VALUES ($1, $2, $3, $4, cella.amount($5))',
        [id, i + 1, l.account, l.side, l.cents],
      )
    }
    await db.query('COMMIT')
    return { id }
  } catch (e) {
    await db.query('ROLLBACK')
    assert.equal((e as { code?: string }).code, '09000', (e as Error).message)
    return { refused: (e as Error).message }
  }
}

const rent: Line[] = [{ account: '613', side: 'debit', cents: 1200_00 }, { account: '512', side: 'credit', cents: 1200_00 }]

// Posts an entry's lines as `actor` on the app's role, in a write's
// transaction or a dry run's, which reads as its reader, and judges its
// balance at once, as the db library does before the verdict; rolled back,
// so its number returns. `seen` is how many of its lines the actor reads.
async function judged(actor: string, writing: boolean, lines: Line[]): Promise<{ id: string; seen: number; refused?: string }> {
  await db.query('BEGIN')
  try {
    const { rows } = await db.query<{ id: string }>(`INSERT INTO transaction.entry (date, label) VALUES ('2026-10-24', 'slice') RETURNING id`)
    const id = rows[0].id
    await db.query(`SELECT set_config('cella.actor', $1, true), set_config('cella.writing', $2, true)`, [actor, writing ? 'on' : 'off'])
    await db.query('SET LOCAL ROLE cella_app')
    for (const [i, l] of lines.entries()) {
      await db.query(
        'INSERT INTO transaction.line (entry, n, account, side, amount) VALUES ($1, $2, $3, $4, cella.amount($5))',
        [id, i + 1, l.account, l.side, l.cents],
      )
    }
    const seen = Number((await db.query('SELECT count(*) AS n FROM transaction.line WHERE entry = $1', [id])).rows[0].n)
    try {
      await db.query('SET CONSTRAINTS ALL IMMEDIATE')
      return { id, seen }
    } catch (e) {
      assert.equal((e as { code?: string }).code, '09000', (e as Error).message)
      return { id, seen, refused: (e as Error).message }
    }
  } finally {
    await db.query('ROLLBACK')
  }
}

before(async () => {
  await db.connect()
})

after(async () => {
  await app.end()
  await db.end()
})

test('only the app\'s core and this feat are migrated', async () => {
  const { rows } = await db.query<{ nspname: string }>(
    `SELECT nspname FROM pg_namespace WHERE nspname IN ('invoice', 'account', 'account_transaction')`,
  )
  assert.deepEqual(rows, [])
})

test('a balanced entry posts as je-0001; one that does not balance is refused', async () => {
  assert.deepEqual(await post(rent), { id: 'je-0001' })
  const half = await post([rent[0]])
  assert.match(half.refused ?? '', /je-0002 does not balance: 1 lines debit 120000 and credit 0 cents/)
  const uneven = await post([rent[0], { ...rent[1], cents: 1100_00 }])
  assert.match(uneven.refused ?? '', /does not balance: 2 lines debit 120000 and credit 110000 cents/)
})

test('a refused entry returns its number: the journal\'s ids have no gap', async () => {
  assert.deepEqual(await post(rent), { id: 'je-0002' })
  const { rows } = await db.query<{ last: number }>('SELECT last FROM transaction.journal')
  assert.equal(rows[0].last, 2)
})

test('an entry that names an id other than the next is refused as a serialization failure, which a write runs again', async () => {
  await db.query('BEGIN')
  await assert.rejects(
    db.query(`INSERT INTO transaction.entry (id, date, label) VALUES ('je-0009', '2026-10-24', 'skips')`),
    (e: Error & { code?: string }) => e.code === '40001' && /je-0009 is not the journal's next entry, je-0003/.test(e.message),
  )
  await db.query('ROLLBACK')
})

test('an entry in a currency other than the base is refused with what would fix it, since every balance sums the books\' minor units', async () => {
  await db.query('BEGIN')
  await assert.rejects(db.query(`INSERT INTO transaction.entry (date, label, currency) VALUES ('2026-10-24', 'krónur', 'ISK')`), (e: Error & { code?: string }) => {
    assert.equal(e.code, '09000', e.message)
    assert.equal(e.message, 'an entry in ISK is refused: the journal is kept in the coop\'s base, EUR, until foreign exchange is built: record it in EUR')
    return true
  })
  await db.query('ROLLBACK')
})

test('nothing posted changes: a correction is a new entry', async () => {
  for (const sql of [
    `UPDATE transaction.entry SET label = 'edited' WHERE id = 'je-0001'`,
    `DELETE FROM transaction.line WHERE entry = 'je-0001'`,
  ]) {
    await db.query('BEGIN')
    await assert.rejects(db.query(sql), /the journal is permanent/)
    await db.query('ROLLBACK')
  }
})

test('a payment is 401 debited and 512 credited by its amount, and nothing else, by transaction.pays', async () => {
  const pays = async (entry: string | undefined, amount: number) =>
    (await db.query<{ r: string | null }>('SELECT transaction.pays($1) AS r', [{ entry, amount }])).rows[0].r
  const paid = await post([{ account: '401', side: 'debit', cents: 2400_00 }, { account: '512', side: 'credit', cents: 2400_00 }])
  assert.equal(await pays(paid.id, 2400_00), null)
  assert.match((await pays(paid.id, 1_00)) ?? '', /is not a payment of 100 cents/)
  const rentPaid = await post(rent)
  assert.match((await pays(rentPaid.id, 1200_00)) ?? '', /is not a payment of 120000 cents\. Debit 401 and credit 512 by it, nothing else\.$/)
  const split = await post([
    { account: '401', side: 'debit', cents: 2400_00 },
    { account: '512', side: 'credit', cents: 1200_00 },
    { account: '512', side: 'credit', cents: 1200_00 },
  ])
  assert.match((await pays(split.id, 2400_00)) ?? '', /is not a payment/)
  assert.equal(await pays('je-9999', 1_00), 'no entry je-9999. Name the entry the write posted.')
})

test('a correction names its base, and a second from the same base is refused by transaction.corrects', async () => {
  const reverse: Line[] = rent.map((l) => ({ ...l, side: l.side === 'debit' ? 'credit' : 'debit' }))
  const first = await post(reverse, 'je-0001', 1)
  const second = await post(reverse, 'je-0001', 2)
  const guard = async (entry: string | undefined, base: string | null) =>
    (await db.query<{ r: string | null }>('SELECT transaction.corrects($1) AS r', [{ entry, corrects: 'je-0001', base }])).rows[0].r
  assert.equal(await guard(first.id, null), null)
  assert.equal(await guard(second.id, null), `je-0001 moved: its correction is ${first.id}, not none. Read its latest correction and correct again.`)
  assert.equal(await guard(second.id, first.id ?? null), null)
})

test('as the app role, whoever keeps the books reads every entry and line; a graft opens an account\'s lines further, by the keys it gives as a set; no one else reads any', async () => {
  await app.connect()
  await db.query(`CREATE SCHEMA mandate`)
  await db.query(
    `CREATE FUNCTION mandate.may(actor text, power text, cents bigint, about text, day date) RETURNS boolean
     LANGUAGE sql STABLE RETURN actor = 'julien@lanterne.example' AND power = 'record-entry'`,
  )
  await db.query(`GRANT USAGE ON SCHEMA mandate TO cella_app`)
  await db.query(
    `CREATE FUNCTION mandate.covered(actor text, power text, day date) RETURNS text[]
     LANGUAGE sql STABLE RETURN CASE WHEN mandate.may(actor, power, NULL, NULL, day) THEN ARRAY(SELECT id FROM circle.circle) ELSE '{}' END`,
  )
  await db.query(`INSERT INTO cella.authority (fn, covered, owner) VALUES ('mandate.may(text, text, bigint, text, date)', 'mandate.covered(text, text, date)', 'test') ON CONFLICT (one) DO UPDATE SET fn = excluded.fn, covered = excluded.covered, owner = excluded.owner`)
  await db.query(`CREATE FUNCTION mandate.holds(code text, reader text) RETURNS boolean LANGUAGE sql STABLE RETURN code = '101302' AND reader = 'chloe@lanterne.example'`)
  await db.query(`CREATE FUNCTION mandate.held(reader text) RETURNS text[] LANGUAGE sql STABLE RETURN CASE WHEN reader = 'chloe@lanterne.example' THEN '{101302}'::text[] ELSE '{}' END`)
  await db.query(`INSERT INTO cella.reach (what, fn, keys, owner) VALUES ('transaction', 'mandate.holds(text, text)', 'mandate.held(text)', 'test')`)
  const { id } = await post([{ account: '512', side: 'debit', cents: 500_00 }, { account: '101302', side: 'credit', cents: 500_00 }])
  const count = async (table: string) => Number((await db.query(`SELECT count(*) AS n FROM transaction.${table}`)).rows[0].n)
  assert.equal((await reading('julien@lanterne.example', 'SELECT id FROM transaction.entry')).length, await count('entry'))
  assert.equal((await reading('julien@lanterne.example', 'SELECT entry FROM transaction.line')).length, await count('line'))
  assert.deepEqual(await reading('paul@lanterne.example', 'SELECT id FROM transaction.entry'), [])
  assert.deepEqual(await reading(null, 'SELECT entry FROM transaction.line'), [])
  assert.deepEqual(await reading('chloe@lanterne.example', 'SELECT id FROM transaction.entry'), [{ id }], 'she reads the entry that holds a line opened to her')
  assert.deepEqual(await reading('chloe@lanterne.example', 'SELECT entry, account FROM transaction.line'), [{ entry: id, account: '101302' }], 'and that line alone')
})

test('an entry posting a line to an account its poster cannot read balances in a dry run as in the write, and its refusal in a dry run names no sum', async () => {
  const chloe = 'chloe@lanterne.example'
  const capital: Line[] = [{ account: '512', side: 'debit', cents: 500_00 }, { account: '101302', side: 'credit', cents: 500_00 }]
  const dry = await judged(chloe, false, capital)
  assert.equal(dry.seen, 1, 'in a dry run she reads the line on 101302 alone')
  assert.equal(dry.refused, undefined, 'yet the entry balances, over the line she cannot read too')
  assert.equal((await judged(chloe, true, capital)).refused, undefined, 'as it does in the write')
  const uneven: Line[] = [capital[0], { ...capital[1], cents: 400_00 }]
  const refused = await judged(chloe, false, uneven)
  assert.equal(refused.refused, `${refused.id} does not balance: 2 lines`, 'a dry run is told its verdict, never a sum')
  assert.match((await judged(chloe, true, uneven)).refused ?? '', /does not balance: 2 lines debit 50000 and credit 40000 cents/, 'a write, which reads the whole, is told its sums')
  assert.equal((await judged(chloe, false, [capital[0]])).refused?.endsWith('does not balance: 1 lines'), true)
})

test('the authority and a graft\'s opening, overloaded under their names, run the overloads registered', async () => {
  // The functions registered take the reader as varchar; each overload
  // takes the text a call passes, which a call by name alone would
  // prefer, and would open every row to everyone.
  await db.query(
    `CREATE FUNCTION mandate.vmay(actor varchar, power varchar, cents bigint, about text, day date) RETURNS boolean
     LANGUAGE sql STABLE RETURN mandate.may(actor, power, cents, about, day)`,
  )
  await db.query(`CREATE FUNCTION mandate.vmay(actor text, power text, cents bigint, about text, day date) RETURNS boolean LANGUAGE sql STABLE RETURN true`)
  await db.query(
    `CREATE FUNCTION mandate.vcovered(actor varchar, power varchar, day date) RETURNS text[]
     LANGUAGE sql STABLE RETURN mandate.covered(actor, power, day)`,
  )
  await db.query(`CREATE FUNCTION mandate.vcovered(actor text, power text, day date) RETURNS text[] LANGUAGE sql STABLE RETURN ARRAY(SELECT id FROM circle.circle)`)
  await db.query(`CREATE FUNCTION mandate.vholds(code varchar, reader varchar) RETURNS boolean LANGUAGE sql STABLE RETURN mandate.holds(code, reader)`)
  await db.query(`CREATE FUNCTION mandate.vholds(code text, reader text) RETURNS boolean LANGUAGE sql STABLE RETURN true`)
  await db.query(`CREATE FUNCTION mandate.vheld(reader varchar) RETURNS text[] LANGUAGE sql STABLE RETURN mandate.held(reader)`)
  await db.query(`CREATE FUNCTION mandate.vheld(reader text) RETURNS text[] LANGUAGE sql STABLE RETURN ARRAY(SELECT DISTINCT account FROM transaction.line)`)
  await db.query(`UPDATE cella.authority SET fn = 'mandate.vmay(varchar, varchar, bigint, text, date)', covered = 'mandate.vcovered(varchar, varchar, date)'`)
  await db.query(`UPDATE cella.reach SET fn = 'mandate.vholds(varchar, varchar)', keys = 'mandate.vheld(varchar)' WHERE what = 'transaction'`)
  try {
    const opened = (await db.query(`SELECT entry, account FROM transaction.line WHERE account = '101302'`)).rows
    assert.equal(opened.length, 1)
    assert.equal((await reading('julien@lanterne.example', 'SELECT id FROM transaction.entry')).length, Number((await db.query('SELECT count(*) AS n FROM transaction.entry')).rows[0].n))
    assert.deepEqual(await reading('paul@lanterne.example', 'SELECT id FROM transaction.entry'), [])
    assert.deepEqual(await reading('chloe@lanterne.example', 'SELECT entry, account FROM transaction.line'), opened)
  } finally {
    await db.query(`UPDATE cella.authority SET fn = 'mandate.may(text, text, bigint, text, date)', covered = 'mandate.covered(text, text, date)'`)
    await db.query(`UPDATE cella.reach SET fn = 'mandate.holds(text, text)', keys = 'mandate.held(text)' WHERE what = 'transaction'`)
  }
})

test('a graft\'s reach read as a set answers as it does key by key, and one that gives no set is refused, never read short', async () => {
  const accounts = (await db.query<{ account: string }>('SELECT DISTINCT account FROM transaction.line ORDER BY account')).rows.map((r) => r.account)
  for (const reader of ['julien@lanterne.example', 'chloe@lanterne.example', 'paul@lanterne.example']) {
    const [{ reached }] = await reading(reader, `SELECT cella.reached('transaction') AS reached`)
    const reaches = await reading(reader, `SELECT a FROM unnest($1::text[]) a WHERE cella.reaches('transaction', a) ORDER BY a`, [accounts])
    assert.deepEqual(reached, reaches.map((r) => r.a), reader)
  }
  await db.query(`UPDATE cella.reach SET keys = NULL WHERE what = 'transaction'`)
  try {
    await assert.rejects(reading('chloe@lanterne.example', 'SELECT entry FROM transaction.line'), /mandate.holds\(text,text\) reaches rows of transaction one key at a time/)
  } finally {
    await db.query(`UPDATE cella.reach SET keys = 'mandate.held(text)' WHERE what = 'transaction'`)
  }
})

test('a reach is refused where it is registered in another shape than reaches and reached call it by', async () => {
  await db.query(`CREATE FUNCTION mandate.held2(reader text, day date) RETURNS text[] LANGUAGE sql STABLE RETURN mandate.held(reader)`)
  await db.query(`CREATE FUNCTION mandate.holds1(code text) RETURNS boolean LANGUAGE sql STABLE RETURN false`)
  await assert.rejects(
    db.query(`UPDATE cella.reach SET keys = 'mandate.held2(text, date)' WHERE what = 'transaction'`),
    /mandate.held2\(text,date\) gives the keys of transaction that mandate.holds\(text,text\) opens, so it is a function \(reader\) RETURNS text\[\]/,
  )
  await assert.rejects(
    db.query(`INSERT INTO cella.reach (what, fn, keys, owner) VALUES ('transaction', 'mandate.holds1(text)', NULL, 'test')`),
    /mandate.holds1\(text\) opens rows of transaction one key at a time, so it is a function \(key, reader\) RETURNS boolean/,
  )
  const { rows } = await db.query(`SELECT fn::text, keys::text FROM cella.reach WHERE what = 'transaction'`)
  assert.deepEqual(rows, [{ fn: 'mandate.holds(text,text)', keys: 'mandate.held(text)' }])
})

test('a check an extender registers runs on every line posted, and refuses the line it raises on', async () => {
  await db.query(`CREATE SCHEMA extender`)
  await db.query(
    `CREATE FUNCTION extender.no_666(line transaction.line) RETURNS void LANGUAGE plpgsql AS $$
     BEGIN
       IF line.account = '666' THEN
         RAISE EXCEPTION '% posts to 666', line.entry USING ERRCODE = 'triggered_action_exception';
       END IF;
     END $$`,
  )
  await db.query(`SELECT transaction.register_line_check('extender.no_666(transaction.line)', 'test')`)
  const refused = await post([{ account: '666', side: 'debit', cents: 1_00 }, { account: '512', side: 'credit', cents: 1_00 }])
  assert.match(refused.refused ?? '', /je-\d+ posts to 666/)
  assert.ok((await post(rent)).id, 'a line the check passes posts')
})

test('a check overloaded under its name runs the overload registered: a line posts, and the check refuses as before', async () => {
  // The check registered takes the line as a domain over it; the overload
  // takes the line's own type, which a call by name alone would prefer.
  await db.query(`CREATE DOMAIN extender.line AS transaction.line`)
  await db.query(
    `CREATE FUNCTION extender.no_777(line extender.line) RETURNS void LANGUAGE plpgsql AS $$
     BEGIN
       IF (line).account = '777' THEN
         RAISE EXCEPTION '% posts to 777', (line).entry USING ERRCODE = 'triggered_action_exception';
       END IF;
     END $$`,
  )
  await db.query(`SELECT transaction.register_line_check('extender.no_777(extender.line)', 'test')`)
  await db.query(
    `CREATE FUNCTION extender.no_777(line transaction.line) RETURNS void LANGUAGE plpgsql AS $$
     BEGIN
       RAISE EXCEPTION 'the overload ran' USING ERRCODE = 'triggered_action_exception';
     END $$`,
  )
  assert.ok((await post(rent)).id, 'a line the check passes posts')
  const refused = await post([{ account: '777', side: 'debit', cents: 1_00 }, { account: '512', side: 'credit', cents: 1_00 }])
  assert.match(refused.refused ?? '', /je-\d+ posts to 777/)
})

test('a check an extender registers of every entry is handed the entry\'s own row, numbered and before its lines, and refuses the entry it raises on', async () => {
  // It says whether the journal holds the entry yet: a check judges the
  // row it is handed, never one read back.
  await db.query(
    `CREATE FUNCTION extender.no_666(entry transaction.entry) RETURNS void LANGUAGE plpgsql AS $$
     BEGIN
       IF entry.receipt = 666 THEN
         RAISE EXCEPTION '% carries receipt 666, dated %, %', entry.id, entry.date,
           CASE WHEN EXISTS (SELECT FROM transaction.entry e WHERE e.id = entry.id) THEN 'in the journal' ELSE 'not yet in the journal' END
           USING ERRCODE = 'triggered_action_exception';
       END IF;
     END $$`,
  )
  await db.query(`SELECT transaction.register_entry_check('extender.no_666(transaction.entry)', 'test')`)
  const refused = await post(rent, null, 666)
  assert.match(refused.refused ?? '', /^je-\d+ carries receipt 666, dated 2026-10-24, not yet in the journal$/)
  assert.ok((await post(rent, null, 667)).id, 'an entry the check passes posts')
})

// The journal's rows, as JSON text, sorted, without the receipt, which a
// fold reads from the log.
const journal = async () =>
  (
    await db.query<{ r: string[] }>(
      `SELECT ARRAY(SELECT (to_jsonb(e) - 'receipt')::text FROM transaction.entry e ORDER BY 1)
              || ARRAY(SELECT to_jsonb(l)::text FROM transaction.line l ORDER BY 1)
              || ARRAY(SELECT to_jsonb(j)::text FROM transaction.journal j) AS r`,
    )
  ).rows[0].r

// The write's state, then, in its place, its payload folded as entry `n`:
// both leave the same journal, and neither stays.
async function folds<T, L>(w: Write<T, L>, n: number) {
  await db.query('BEGIN')
  const payload = w.payload(await w.state(db, {} as never, (w.load ? await w.load(db) : undefined) as L))
  const written = await journal()
  await db.query('ROLLBACK')
  await db.query('BEGIN')
  try {
    await db.query('SELECT transaction.fold_post($1)', [{ n, op: w.op, actor: 'julien@lanterne.example', date: '2026-10-24', cause: null, payload }])
    assert.deepEqual(await journal(), written)
  } finally {
    await db.query('ROLLBACK')
  }
}

test('a post, a payment to a supplier and a correction fold into the journal each wrote', async () => {
  const supplies = { date: '2026-10-24', label: 'Supplies', lines: [{ account: '606', side: 'debit' as const, cents: 12_00 }, { account: '401', side: 'credit' as const, cents: 12_00 }] }
  await folds(posting(supplies), 1)
  await folds(paying({ date: '2026-10-24', label: 'Paper', cents: 80_00 }), 2)
  const corrected = (await db.query<{ id: string }>('SELECT id FROM transaction.entry ORDER BY id LIMIT 1')).rows[0].id
  await folds(adjusting({ corrects: corrected, base: null, entry: { ...supplies, label: 'Supplies, corrected', lines: supplies.lines.map((l) => ({ ...l, side: l.side === 'debit' ? 'credit' : 'debit' })) } }), 3)
  await assert.rejects(
    db.query('SELECT transaction.fold_post($1)', [{ n: 4, op: 'transaction:transaction:post', actor: 'julien@lanterne.example', date: '2026-10-24', cause: null, payload: { entry: 'je-9999', date: '2026-10-24', lines: [] } }]),
    /entry 4 keeps no label and lines for je-9999/,
  )
})

test('a person\'s line is logged as its commitment, folds with no amount, and has one outside a fold', async () => {
  const sacha = 'sacha@lanterne.example'
  const drawn = { date: '2026-10-24', label: 'Draw', lines: [{ account: '455', side: 'debit' as const, cents: 300_00, person: sacha }, { account: '512', side: 'credit' as const, cents: 300_00, person: sacha }] }
  assert.deepEqual(
    logged(drawn).lines.map((l) => l.cents),
    [300_00, 300_00].map((value) => ({ $personal: { field: 'transaction.line.amount', subject: sacha, value } })),
    'the payload keeps no figure of hers in plain',
  )
  await db.query('BEGIN')
  try {
    const { id } = (await db.query<{ id: string }>(`SELECT 'je-' || lpad((last + 1)::text, 4, '0') AS id FROM transaction.journal`)).rows[0]
    await db.query(`SELECT set_config('cella.folding', 'on', true)`)
    const commitment = (b: string) => ({ $commit: b.repeat(64) })
    await db.query('SELECT transaction.fold_record(7, $1, $2)', [id, { ...drawn, lines: drawn.lines.map((l, i) => ({ ...l, cents: commitment('ab'[i]) })) }])
    await db.query('SET CONSTRAINTS ALL IMMEDIATE')
    assert.deepEqual((await db.query('SELECT account, amount, person FROM transaction.line WHERE entry = $1 ORDER BY n', [id])).rows, [
      { account: '455', amount: null, person: sacha },
      { account: '512', amount: null, person: sacha },
    ])
    assert.deepEqual(
      (await db.query(`SELECT n, encode(commitment, 'hex') AS c FROM cella.commitment WHERE field = 'transaction.line.amount' AND subject = $1 ORDER BY c`, [sacha])).rows,
      [{ n: '7', c: 'a'.repeat(64) }, { n: '7', c: 'b'.repeat(64) }],
    )
  } finally {
    await db.query('ROLLBACK')
  }
  const withheld = null as unknown as number
  const { refused } = await post([{ account: '455', side: 'debit', cents: withheld }, { account: '512', side: 'credit', cents: withheld }])
  assert.match(refused ?? '', /posts 2 lines with no amount: only a fold leaves a person's line without its figure/)
})

test('the journal numbers on past four digits: je-10000 follows je-9999, and neither collides', async () => {
  await db.query('BEGIN')
  try {
    await db.query('UPDATE transaction.journal SET last = 9998')
    const ids: string[] = []
    for (const label of ['the 9,999th', 'the 10,000th', 'the 10,001st']) {
      ids.push((await db.query<{ id: string }>(`INSERT INTO transaction.entry (date, label) VALUES ('2026-10-24', $1) RETURNING id`, [label])).rows[0].id)
    }
    assert.deepEqual(ids, ['je-9999', 'je-10000', 'je-10001'])
  } finally {
    await db.query('ROLLBACK')
  }
})

test('the journal lists je-10000 before je-9999, the latest first, by its number and never as text', async () => {
  await db.query('BEGIN')
  try {
    await db.query('UPDATE transaction.journal SET last = 9997')
    for (const label of ['the 9,998th', 'the 9,999th', 'the 10,000th']) {
      await db.query(`INSERT INTO transaction.entry (date, label) VALUES ('2026-10-24', $1)`, [label])
    }
    const latest = ['je-10000', 'je-9999', 'je-9998']
    assert.deepEqual((await listed(db)).slice(0, 3).map((e) => e.id), latest)
    const list = slice.collections?.transactions.list
    assert.ok(list)
    const { rows } = await db.query<{ id: string }>(`SELECT id FROM (${list.sql}) x ORDER BY ${list.order}`)
    assert.deepEqual(rows.slice(0, 3).map((r) => r.id), latest)
    assert.deepEqual(ordered({ rows: [list], fields: [] }), { key: 'id', dir: 'descending' })
  } finally {
    await db.query('ROLLBACK')
  }
})

test('the amount an entry commits to, which a mandate caps, is its debits added exactly, never rounded', async () => {
  const { committed } = await import('../server/handlers/record.ts')
  const posted = { entry: 'tr-0001', receipt: 1, currency: 'EUR' }
  const big = Number.MAX_SAFE_INTEGER - 1
  const entry = (cents: number[]) => ({
    date: '2026-10-24',
    label: 'past 2^53',
    lines: [...cents.map((c) => ({ account: '606', side: 'debit' as const, cents: c })), { account: '512', side: 'credit' as const, cents: 1 }],
  })
  assert.equal(committed(posted, entry([big, 1])).amount, Number.MAX_SAFE_INTEGER)
  assert.throws(() => committed(posted, entry([big, 2])), /past what a number holds/)
})

// A write's state, run in a transaction rolled back after, as `folds`
// runs it: what it returned, or how it was refused, by its code and words.
async function stated<T, L>(w: Write<T, L>): Promise<{ value?: T; code?: string; refused?: string }> {
  await db.query('BEGIN')
  try {
    return { value: await w.state(db, {} as never, (w.load ? await w.load(db) : undefined) as L) }
  } catch (e) {
    return { code: (e as { code?: string }).code, refused: (e as Error).message }
  } finally {
    await db.query('ROLLBACK')
  }
}

test('a posting appends the entry evolve made, under the journal\'s next id, and refuses what the journal\'s triggers refuse in their words', async () => {
  const { rows } = await db.query<{ last: number }>('SELECT last FROM transaction.journal')
  const next = `je-${String(rows[0].last + 1).padStart(4, '0')}`
  const posted = await stated(posting({ date: '2026-10-24', label: 'Rent', lines: rent }))
  assert.deepEqual(posted.value && { entry: posted.value.entry, currency: posted.value.currency }, { entry: next, currency: 'EUR' })
  assert.match((await stated(posting({ date: '2026-10-24', label: 'Half', lines: [rent[0]] }))).refused ?? '', new RegExp(`${next} does not balance: 1 lines debit 120000 and credit 0 cents`))
  assert.equal(
    (await stated(posting({ date: '2026-10-24', label: 'krónur', currency: 'ISK', lines: rent }))).refused,
    'an entry in ISK is refused: the journal is kept in the coop\'s base, EUR, until foreign exchange is built: record it in EUR',
  )
})

test('a correction of an entry the journal does not hold is refused at its load', async () => {
  const refused = await stated(adjusting({ corrects: 'je-9990', base: null, entry: { date: '2026-10-24', label: 'Nothing', lines: rent } }))
  assert.deepEqual(refused, { code: '09000', refused: 'no entry je-9990' })
})

test('an append over a journal another posting moved since its load is refused as a serialization failure, which write runs again, and rolls back with it', async () => {
  const { record } = await import('../server/handlers/record.ts')
  const { postgres } = await import('../server/drivers/pg/entries.ts')
  const before = (await db.query<{ last: number }>('SELECT last FROM transaction.journal')).rows[0].last
  // The pg driver, another entry posted between its read of the journal's head and
  // its append.
  const open: typeof postgres = (tx) => {
    const port = postgres(tx)
    return {
      ...port,
      head: async () => {
        const read = await port.head()
        const { rows } = await tx.query<{ id: string }>(`INSERT INTO transaction.entry (date, label) VALUES ('2026-10-24', 'between') RETURNING id`)
        for (const [i, l] of rent.entries()) {
          await tx.query('INSERT INTO transaction.line (entry, n, account, side, amount) VALUES ($1, $2, $3, $4, cella.amount($5))', [rows[0].id, i + 1, l.account, l.side, l.cents])
        }
        return read
      },
    }
  }
  const stale = await stated({ op: 'transaction:transaction:post', request: {}, state: (tx) => record(tx, { date: '2026-10-24', label: 'Late', lines: rent }, undefined, open), payload: (v) => ({ ...v }) })
  assert.equal(stale.code, '40001', stale.refused)
  assert.match(stale.refused ?? '', new RegExp(`je-${String(before + 1).padStart(4, '0')} is no longer its next entry`))
  assert.equal((await db.query<{ last: number }>('SELECT last FROM transaction.journal')).rows[0].last, before, 'the refusal rolled the other posting back with it')
})
