// The notary unavoidable, end to end on a seeded Lanterne: a write's state
// lands only inside a transaction `cella.begin` opened and `cella.submit`
// settled. The seed founded Lanterne as the log's first entry, and
// every table a feat or a graft made is registered. A psql insert, as the
// app or as a superuser, is refused; a handler that skips submit, or rolls
// its verdict back to a savepoint, commits nothing; the app writes no row of
// the keyring or authority but by their owners' functions, and a device
// planted by one beside a signed write, in a slice it does not span,
// commits nothing, its table named; a verdict settles only the write
// begun; a decision commits with its effects and never without one it
// requires; an effect cites only an entry its own write appended and
// `cella.follows` lets it follow, and one citing anything else, or
// appended with no write begun, uses no number; and only a superuser
// unbinds. Run by `cella test e2e notarised`.
// unfolded: its log does not verify: it registers a test's effect around the notary, which no migration registers and its logged effects then follow

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { recordRun } from '@cella/org-import/api'
import { foundScope } from '@cella/org-graft-membership-motion/api'
import { single, type Db, type Deps } from '@cella/org-db'
import { sign } from './lanterne.ts'

const su = new pg.Client()
const app = new pg.Client({ user: 'cella_app' })
const camille = 'camille@lanterne.example'
const nobody = 'nobody@lanterne.example'
const as = (db: Db = app): Deps => ({ db, actor: camille, sign: sign(camille) })
// The record and the founding, each called with one item, answering its
// write's outcome.
const record = single(recordRun)
const found = single(foundScope)

const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
const head = async () => Number((await one<{ n: string }>('SELECT n FROM cella.head')).n)
const runs = async () => Number((await one<{ n: string }>('SELECT count(*) AS n FROM import.run')).n)

// A write by hand, as a handler makes one: the run it records, its signed
// request and its payload, for `import:run:record`.
async function recording(db: pg.Client) {
  const op = 'import:run:record'
  const request = { kind: 'members', name: 'by-hand.csv', dry: true, lines: 0 }
  const signed = { request, ...(await sign(camille)(op, request)) }
  await db.query(`SELECT set_config('cella.actor', $1, true)`, [camille])
  await db.query('SELECT cella.begin($1, $2, $3)', [op, camille, signed])
  const { rows } = await db.query<{ id: string; circle: string }>(
    `INSERT INTO import.run (kind, name, actor, day, dry, settled, refused, lines)
     VALUES ('members', 'by-hand.csv', $1, cella.verdict_date(), true, 0, 0, '[]') RETURNING id, circle`,
    [camille],
  )
  const payload = { run: rows[0].id, circle: rows[0].circle, kind: 'members', name: 'by-hand.csv', dry: true, settled: 0, refused: 0, lines: [] }
  return { signed, submit: () => db.query('SELECT cella.submit($1, $2, $3, $4)', [op, payload, camille, signed]) }
}

before(async () => {
  await su.connect()
  await app.connect()
})

after(async () => {
  await app.end()
  await su.end()
})

test('the seed founds Lanterne as the log\'s first entry, and every table a feat or a graft made is registered', async () => {
  assert.equal(await head(), 1)
  const first = await one<{ op: string; actor: string; motion: string }>(`SELECT op, actor, cella.opened(1) ->> 'motion' AS motion FROM cella.log WHERE n = 1`)
  assert.deepEqual(first, { op: 'membership-motion:scope:found', actor: camille, motion: 'm-2021-001' })
  assert.equal((await one<{ v: boolean }>('SELECT cella.verify_log() AS v')).v, true)
  const tables = await one<{ made: string; registered: string; triggered: string }>(
    `SELECT count(*) AS made,
            count(*) FILTER (WHERE EXISTS (SELECT FROM cella.state s WHERE s.schema = n.nspname AND s.tab = c.relname)) AS registered,
            count(*) FILTER (WHERE EXISTS (SELECT FROM pg_trigger t WHERE t.tgrelid = c.oid AND t.tgname = 'notarised')
                               AND EXISTS (SELECT FROM pg_trigger t WHERE t.tgrelid = c.oid AND t.tgname = 'notarised_truncate')) AS triggered
     FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE c.relkind IN ('r', 'p') AND n.nspname NOT IN ('cella', 'vault', 'migration', 'public', 'information_schema')
       AND n.nspname NOT LIKE 'pg\\_%'`,
  )
  assert.ok(Number(tables.made) > 50, `${tables.made} tables`)
  assert.deepEqual(tables, { made: tables.made, registered: tables.made, triggered: tables.made })
  const again = await found({ form: 'scop-sarl-fr', motion: 'm-2021-001', from: 'again', load: async () => ({}) }, as())
  assert.equal(again.state, 'refused')
  assert.match((again as { reason: string }).reason, /an org is founded once, as its log's first entry; the log holds 1 already/)
})

test('a psql write is refused, as the app or as a superuser', async () => {
  for (const [db, sql] of [
    [su, `INSERT INTO contact.contact (id, kind, name) VALUES ('cl-forged', 'company', 'Forged')`],
    [su, `UPDATE contact.contact SET tags = tags || '{forged}'`],
    [su, `DELETE FROM document_membership.reading`],
    [su, 'TRUNCATE timesheet.entry CASCADE'],
    [app, `INSERT INTO import.run (kind, name, actor, day, dry, settled, refused, lines) VALUES ('members', 'x.csv', '${camille}', '2026-10-25', true, 0, 0, '[]')`],
  ] as const) {
    await assert.rejects(db.query(sql), (e: Error & { code?: string }) => {
      assert.equal(e.code, '09000', `${sql}: ${e.message}`)
      assert.match(e.message, /is written outside a write: state changes only in a transaction cella.begin opens and cella.submit settles/)
      return true
    })
  }
  assert.equal(Number((await one<{ n: string }>(`SELECT count(*) AS n FROM contact.contact WHERE id IN ('cl-forged', 'cl-unbound')`)).n), 0)
})

test('a handler that skips submit commits nothing', async () => {
  const before = { head: await head(), runs: await runs() }
  // The handler's connection, minus its submit: the state is written, and
  // the transaction is asked to commit with no verdict.
  const db: Db = app
  const skipping: Db = {
    query: <R>(text: string, values?: unknown[]) =>
      text.includes('cella.submit') ? Promise.resolve({ rows: [{ verdict: '0' } as R], rowCount: 1 }) : db.query<R>(text, values),
  }
  const out = await record({ kind: 'members', name: 'skipped.csv', dry: true, lines: [] }, as(skipping))
  assert.equal(out.state, 'refused')
  assert.match((out as { reason: string }).reason, /import:run:record by its actor was never submitted: a write's state commits only with its verdict/)
  assert.deepEqual({ head: await head(), runs: await runs() }, before)
  const made = await record({ kind: 'members', name: 'made.csv', dry: true, lines: [] }, as())
  assert.equal(made.state, 'settled', made.state === 'refused' ? made.reason : '')
  assert.deepEqual({ head: await head(), runs: await runs() }, { head: before.head + 1, runs: before.runs + 1 })
})

test('a verdict rolled back to a savepoint commits nothing', async () => {
  const before = { head: await head(), runs: await runs() }
  await app.query('BEGIN')
  const w = await recording(app)
  await app.query('SAVEPOINT verdict')
  await w.submit()
  await app.query('ROLLBACK TO SAVEPOINT verdict')
  await assert.rejects(app.query('COMMIT'), /was never submitted/)
  assert.deepEqual({ head: await head(), runs: await runs() }, before)
  // Released, the savepoint keeps it.
  await app.query('BEGIN')
  const kept = await recording(app)
  await app.query('SAVEPOINT verdict')
  await kept.submit()
  await app.query('RELEASE SAVEPOINT verdict')
  await app.query('COMMIT')
  assert.deepEqual({ head: await head(), runs: await runs() }, { head: before.head + 1, runs: before.runs + 1 })
})

test('a device planted beside a signed write commits nothing, the table it planted in named', async () => {
  const devices = async () => Number((await one<{ n: string }>('SELECT count(*) AS n FROM person.device')).n)
  const before = { head: await head(), runs: await runs(), devices: await devices() }
  const other = await one<{ address: string }>('SELECT address FROM person.device WHERE address <> $1 LIMIT 1', [camille])
  await app.query('BEGIN')
  const w = await recording(app)
  await app.query(`SELECT person.enrol_device(decode(repeat('ab', 32), 'hex'), 'ed25519', $1, 'planted', cella.verdict_date(), NULL)`, [other.address])
  await w.submit()
  await assert.rejects(app.query('COMMIT'), (e: Error & { code?: string }) => {
    assert.equal(e.code, '09000', e.message)
    assert.match(e.message, /import:run:record changed 1 row\(s\) of person\.device, a slice no entry of its write spans \(it spans import\)/)
    return true
  })
  assert.deepEqual({ head: await head(), runs: await runs(), devices: await devices() }, before)
})

test('the app writes no device, tenure, mandate or legal mandate but by their owners\' functions', async () => {
  const other = await one<{ address: string }>('SELECT address FROM person.device WHERE address <> $1 LIMIT 1', [camille])
  const tenure = await one<{ id: string }>('SELECT id FROM circle.tenure LIMIT 1')
  const mandate = await one<{ id: string }>('SELECT id FROM circle.mandate LIMIT 1')
  const legal = await one<{ id: string }>('SELECT id FROM policy.legal LIMIT 1')
  const writes: [string, unknown[]][] = [
    [`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode(repeat('ab', 32), 'hex'), 'ed25519', $1, 'planted', cella.verdict_date())`, [other.address]],
    [`UPDATE person.device SET revoked = cella.verdict_date() WHERE address = $1`, [other.address]],
    [`DELETE FROM person.device WHERE address = $1`, [other.address]],
    [`INSERT INTO circle.tenure (holder, role, circle) VALUES ($1, 'lead', circle.assembly())`, [other.address]],
    [`UPDATE circle.tenure SET until = cella.verdict_date() WHERE id = $1`, [tenure.id]],
    [`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES (circle.assembly(), circle.assembly(), 'adopt-policy', 'planted', cella.verdict_date())`, []],
    [`UPDATE circle.mandate SET revoked = cella.verdict_date() WHERE id = $1`, [mandate.id]],
    [`INSERT INTO policy.legal (id, form, key, grantee, power, scope, says, source) VALUES ('scop-sarl-fr:planted', 'scop-sarl-fr', 'planted', 'person', 'adopt-policy', 'holder', 'planted', 'planted')`, []],
    [`UPDATE policy.legal SET until = cella.verdict_date() WHERE id = $1`, [legal.id]],
  ]
  for (const [sql, values] of writes) {
    await app.query('BEGIN')
    try {
      await recording(app)
      await assert.rejects(app.query(sql, values), (e: Error & { code?: string }) => {
        assert.equal(e.code, '42501', `${sql}: ${e.message}`)
        assert.match(e.message, /permission denied for table (device|tenure|mandate|legal)/)
        return true
      })
    } finally {
      await app.query('ROLLBACK')
    }
  }
})

test('a verdict settles only the write begun, and one write is one transaction', async () => {
  const proof = await sign(camille)('import:run:record', {})
  const adding = { request: {}, ...(await sign(camille)('contact:contact:add', {})) }
  const refused = async (sql: string, values: unknown[], why: RegExp) => {
    await app.query('BEGIN')
    try {
      await assert.rejects(app.query(sql, values), why)
    } finally {
      await app.query('ROLLBACK')
    }
  }
  const submit = `SELECT cella.submit('import:run:record', '{}', $1, $2)`
  await refused(submit, [camille, { request: {}, ...proof }], /import:run:record was not begun: a write opens with cella.begin/)
  await app.query('BEGIN')
  try {
    await app.query(`SELECT cella.begin('contact:contact:add', $1, $2)`, [camille, adding])
    await assert.rejects(app.query(submit, [camille, { request: {}, ...proof }]), /import:run:record by its actor is not the write this transaction began, contact:contact:add by its actor/)
  } finally {
    await app.query('ROLLBACK')
  }
  await app.query('BEGIN')
  try {
    await app.query(`SELECT cella.begin('contact:contact:add', $1, $2)`, [camille, adding])
    await assert.rejects(
      app.query(`SELECT cella.begin('contact:contact:add', $1, $2)`, [camille, adding]),
      /opened contact:contact:add already: one write, one transaction/,
    )
  } finally {
    await app.query('ROLLBACK')
  }
})

// Hole 3 of the write path's review: the app's role set `cella.writing`
// and read every payslip and secret stance with no begin and no
// signature. Now only a transaction `cella.begin` opened after checking a
// member's signature reads as a write's, from the notary's own state.
test('only a write the notary began, its signature checked, reads as writing', async () => {
  const counted = async (db: pg.Client) => ({
    payslips: Number((await db.query<{ n: string }>('SELECT count(*) AS n FROM payslip.payslip')).rows[0].n),
    stances: Number((await db.query<{ n: string }>('SELECT count(*) AS n FROM motion.vote')).rows[0].n),
    writing: (await db.query<{ w: boolean }>('SELECT cella.writing() AS w')).rows[0].w,
  })
  const all = { ...(await counted(su)), writing: false }
  assert.ok(all.payslips > 0, 'the seed pays someone')
  const none = { payslips: 0, stances: 0, writing: false }
  const within = async <R>(run: () => Promise<R>): Promise<R> => {
    await app.query('BEGIN')
    try {
      await app.query(`SELECT set_config('cella.actor', $1, true)`, [nobody])
      return await run()
    } finally {
      await app.query('ROLLBACK')
    }
  }
  // Setting the old setting by hand is refused, and reads nothing more.
  await within(() => assert.rejects(app.query(`SELECT set_config('cella.writing', 'on', true)`), /permission denied to set parameter "cella.writing"/))
  assert.deepEqual(await within(() => counted(app)), none, `${nobody}, signed in with no mandate, reads no payslip and no stance`)
  // A begin whose signature does not check is refused before any state:
  // one signed for another op, one whose signature was altered, and one
  // whose nonce a receipt already holds.
  const other = { request: {}, ...(await sign(camille)('contact:contact:add', {})) }
  await within(() => assert.rejects(app.query(`SELECT cella.begin('import:run:record', $1, $2)`, [camille, other]), /the signature does not verify/))
  const altered = { ...other, sig: (other.sig.startsWith('0') ? '1' : '0') + other.sig.slice(1) }
  await within(() => assert.rejects(app.query(`SELECT cella.begin('contact:contact:add', $1, $2)`, [camille, altered]), /the signature does not verify/))
  await app.query('BEGIN')
  const spent = await recording(app)
  await spent.submit()
  await app.query('COMMIT')
  await within(() => assert.rejects(app.query(`SELECT cella.begin('import:run:record', $1, $2)`, [camille, spent.signed]), /was already counted.*a signature counts once/))
  // A dry run, unsigned, reads as its reader, and no submit settles it.
  assert.deepEqual(
    await within(async () => {
      await app.query(`SELECT cella.rehearse('import:run:record', $1, decode($2, 'hex'))`, [nobody, other.device])
      return counted(app)
    }),
    none,
    'a rehearsal reads as its reader',
  )
  // A write begun with its member's signature reads the whole, until it ends.
  assert.deepEqual(
    await within(async () => {
      await app.query(`SELECT cella.begin('contact:contact:add', $1, $2)`, [camille, other])
      return counted(app)
    }),
    { ...all, writing: true },
    'a signed write reads every payslip and every stance',
  )
  assert.equal((await app.query<{ w: boolean }>('SELECT cella.writing() AS w')).rows[0].w, false, 'the write ends with its transaction')
})

test('a decision commits with its effects, each citing its own write, and never without one it requires', async () => {
  const note = 'test:run:note'
  await su.query(`SELECT cella.lets_follow('import:run:record', $1, 'e2e', true)`, [note])
  try {
    const before = await head()
    await app.query('BEGIN')
    const lacking = await recording(app)
    await lacking.submit()
    await assert.rejects(app.query('COMMIT'), /import:run:record, entry \d+, settles without test:run:note, which it requires/)
    assert.equal(await head(), before)

    await app.query('BEGIN')
    const w = await recording(app)
    await w.submit()
    await app.query('SELECT cella.follow($1, $2, $3)', [note, { lines: 0 }, before + 1])
    await app.query('COMMIT')
    assert.equal(await head(), before + 2)
    const effect = await one('SELECT cause, receipt, settled FROM cella.log WHERE n = $1', [before + 2])
    assert.deepEqual(effect, { cause: String(before + 1), receipt: null, settled: true })
    assert.equal((await one<{ v: boolean }>('SELECT cella.verify_log() AS v')).v, true)

    // An entry another transaction appended authorises nothing.
    await app.query('BEGIN')
    try {
      await (await recording(app)).submit()
      await assert.rejects(
        app.query('SELECT cella.follow($1, $2, $3)', [note, { lines: 0 }, before + 1]),
        new RegExp(`test:run:note cites entry ${before + 1}, which this write did not append`),
      )
    } finally {
      await app.query('ROLLBACK')
    }
    assert.equal(await head(), before + 2)
  } finally {
    await su.query(`DELETE FROM cella.follows WHERE owner = 'e2e'`)
  }
})

test('an effect citing no entry, appended with no write begun, or by an op cella.follows does not let follow its cause is refused, nothing committed and no number used', async () => {
  const note = 'test:run:note'
  await su.query(`SELECT cella.lets_follow('import:run:record', $1, 'e2e')`, [note])
  try {
    const before = await head()
    const refused = async (op: string, cause: number, why: RegExp, begun = true) => {
      await app.query('BEGIN')
      try {
        if (begun) {
          await (await recording(app)).submit()
        }
        await assert.rejects(app.query('SELECT cella.follow($1, $2, $3)', [op, { lines: 0 }, cause]), (e: Error & { code?: string }) => {
          assert.equal(e.code, '09000', e.message)
          assert.match(e.message, why)
          return true
        })
      } finally {
        await app.query('ROLLBACK')
      }
      assert.equal(await head(), before)
    }
    await refused(note, 0, /test:run:note cites entry 0, which this write did not append: an effect follows an entry of its own write/)
    await refused(note, before + 1, /test:run:note follows no write: an effect is appended in the transaction of the decision it follows/, false)
    await refused('test:run:stray', before + 1, /test:run:stray may not follow import:run:record: cella.follows registers no such effect/)
    // No number was used: the next write takes the one after the head.
    const made = await record({ kind: 'members', name: 'after.csv', dry: true, lines: [] }, as())
    assert.equal(made.state === 'settled' && made.entry, before + 1)
  } finally {
    await su.query(`DELETE FROM cella.follows WHERE owner = 'e2e'`)
  }
})

test('only a superuser unbinds', async () => {
  await assert.rejects(app.query('SET cella.unbound = on'), /permission denied to set parameter "cella.unbound"/)
  await su.query('BEGIN')
  await su.query('SET LOCAL cella.unbound = on')
  await su.query(`INSERT INTO contact.contact (id, kind, name) VALUES ('cl-unbound', 'company', 'Unbound')`)
  await su.query('ROLLBACK')
  assert.equal(Number((await one<{ n: string }>(`SELECT count(*) AS n FROM contact.contact WHERE id IN ('cl-forged', 'cl-unbound')`)).n), 0)
})
