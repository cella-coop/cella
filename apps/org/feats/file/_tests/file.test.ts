// The files alone, on a database holding only the app's core and this
// feat: a file points at a blob named by the BLAKE3 of its bytes, which
// the log commits to, and is the file evolve makes from its entry; a
// file never changes, and its class and subject
// must agree; who may open it, by its own guard (`file.opens`); what
// `file.stored` refuses; a personal file's name and hash are commitments
// in the log, now the blob's own fields; a call of two uploads stores
// both as one entry; and reads under row-level
// security, the policy on `file.file`, its name and hash read through
// `blob.held` only for the rows the reader reads. BLAKE3's reference
// vector, the 10 MiB limit, each class's part and a blob's immutability
// are blob's own tests (`cella test slice blob`). Run by `cella test
// slice file`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'
import { against, committed, content, file } from '../server/api/index.ts'
import { replay, type Entry } from '../shared/models/index.ts'

const db = new pg.Client()

// Who reads, on the app's role as the server connects: the rows a query
// returns read as `actor`, or as no one. A stub authority stands in for
// core's, which says who holds a power by seats this test does not make.
const app = new pg.Client({ user: 'cella_app' })
const reading = async (actor: string | null, sql: string, values: unknown[] = []) => {
  await app.query(`SELECT set_config('cella.actor', $1, false)`, [actor ?? ''])
  return (await app.query(sql, values)).rows
}
const scope = 'test.example'
const camille = 'camille@test.example'
const sofia = 'sofia@test.example'
const as: Deps = { db, actor: camille, sign: signer(scope, camille, fixture(camille, 'laptop')) }
const abc = new TextEncoder().encode('abc')
// The upload called with one item, answering its write's outcome.
const upload = single(api.upload)

// Stores a blob directly, below the notary, and a file pointing at it: a
// stand-in for `file.fold_storing`, which a write's own path takes.
const add = async (id: string, blob: string, cls: string, subject: string | null, uploader: string) => {
  await db.query(
    `INSERT INTO blob.blob (id, class, subject, name, type, size, bytes, uploader, uploaded) VALUES ($1, $2, $3, 'x.pdf', 'application/pdf', 3, $4, $5, '2026-10-24')`,
    [blob, cls, subject, abc, uploader],
  )
  await db.query(`INSERT INTO file.file (id, blob, class, subject, uploader) VALUES ($1, $2, $3, $4, $5)`, [id, blob, cls, subject, uploader])
}

const refused = async (run: () => Promise<unknown>, says: RegExp) => {
  await db.query('BEGIN')
  try {
    await assert.rejects(run(), (e: Error) => {
      assert.match(e.message, says)
      return true
    })
  } finally {
    await db.query('ROLLBACK')
  }
}

before(async () => {
  await db.connect()
  // Every actor holds every power, in place of core's guard on every power,
  // which reads seats and mandates this test does not make.
  // Every feature is enabled everywhere too, in place of core's guard on
  // enabling, which reads a layout this test does not make.
  await db.query(`DELETE FROM cella.guard WHERE fn IN ('circle_person.empowered(jsonb)'::regprocedure, 'circle.enabling(jsonb)'::regprocedure)`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
})

after(async () => {
  await app.end()
  await db.end()
})

test('only the app\'s core and this feat are migrated', async () => {
  const { rows } = await db.query(`SELECT nspname FROM pg_namespace WHERE nspname IN ('membership', 'expense', 'expense_file')`)
  assert.deepEqual(rows, [])
})

test('a file of the coop\'s own points at a blob named by the BLAKE3 of its bytes, which the log commits to', async () => {
  const out = await upload({ class: 'none', subject: null, name: 'statutes.txt', type: 'text/plain', bytes: abc }, as)
  assert.equal(out.state, 'settled', out.state === 'refused' ? out.reason : '')
  const [f] = await file(db, ['fi-0001'])
  // BLAKE3("abc"), the reference vector anyone can compute again.
  assert.equal(f?.hash, '6437b3ac38465133ffb63b75273a8db548c558465d79db03fd359c6cd5bd9d85')
  assert.deepEqual({ class: f?.class, subject: f?.subject, size: f?.size, uploader: f?.uploader, uploaded: f?.uploaded }, {
    class: 'none', subject: null, size: 3, uploader: camille, uploaded: '2026-10-24',
  })
  const { rows } = await db.query<{ form: Record<string, unknown> }>(`SELECT form FROM cella.log WHERE op = 'file:file:upload'`)
  assert.equal(rows[0].form.hash, f?.hash)
  assert.equal(rows[0].form.name, 'statutes.txt')
})

test('an upload writes the file evolve makes from its entry, from none', async () => {
  const { rows } = await db.query<Entry>(
    `SELECT n::int, op, actor, to_char(date, 'YYYY-MM-DD') AS date, form AS payload, coalesce(form -> '$v', '{}') AS v FROM cella.log WHERE op = 'file:file:upload' ORDER BY n`,
  )
  assert.deepEqual(await against(db, replay(rows)), [])
  assert.deepEqual([...replay(rows).keys()], ['fi-0001'])
})

test('a call of two uploads stores both, each its own file, as one entry signed once', async () => {
  const out = await api.upload([
    { class: 'none', subject: null, name: 'minutes.txt', type: 'text/plain', bytes: new TextEncoder().encode('minutes') },
    { class: 'none', subject: null, name: 'budget.txt', type: 'text/plain', bytes: new TextEncoder().encode('budget') },
  ], as)
  assert.deepEqual(out.refused, [])
  assert.deepEqual(out.applied.map((s) => s.file), ['fi-0002', 'fi-0003'])
  const { rows } = await db.query<{ names: string[] }>(`SELECT array_agg(i ->> 'name' ORDER BY o) AS names FROM cella.log, cella.items(form) WITH ORDINALITY AS t(i, o) WHERE n = $1`, [out.entry])
  assert.deepEqual(rows[0].names, ['minutes.txt', 'budget.txt'], 'the one entry logs each upload in the call\'s order')
  assert.deepEqual((await file(db, ['fi-0003', 'fi-0002', 'fi-0099'])).map((f) => f.name), ['budget.txt', 'minutes.txt'], 'a read by ids answers in their order, one not there left out')
})

test('a file never changes, and its class and subject must agree', async () => {
  await refused(() => db.query(`UPDATE file.file SET uploader = 'other@test.example' WHERE id = 'fi-0001'`), /fi-0001 never changes once uploaded/)
  await refused(
    () => db.query(`INSERT INTO file.file (blob, class, subject, uploader) VALUES ('bl-9999', 'payroll', NULL, $1)`, [camille]),
    /file_check/,
  )
})

test('the coop\'s own files open to anyone, a personal file to whom it concerns and who uploaded it', async () => {
  await add('fi-8201', 'bl-8201', 'expense-receipt', sofia, sofia)
  await add('fi-8202', 'bl-8202', 'payroll', sofia, camille)
  const opens = async (id: string, who: string | null) => (await content(db, id, who))?.open
  assert.equal(await opens('fi-0001', 'anyone@test.example'), true)
  assert.equal(await opens('fi-8201', sofia), true)
  assert.equal(await opens('fi-8201', camille), false)
  assert.equal(await opens('fi-8202', sofia), true)
  assert.equal(await opens('fi-8202', camille), true)
  assert.equal(await opens('fi-8202', 'hugo@test.example'), false)
  assert.equal(await opens('fi-8202', null), false)
  assert.equal(await content(db, 'fi-0009', camille), null)
})

test('file.stored says why a file is not the one a write stored', async () => {
  await db.query('BEGIN')
  try {
    const stored = async (id: string, cls: string, subject: string | null) =>
      (await db.query<{ r: string | null }>('SELECT file.stored($1, $2, $3) AS r', [id, cls, subject])).rows[0].r
    assert.match((await stored('fi-0009', 'none', null)) ?? '', /no file fi-0009/)
    // Outside a write, no one is acting, so its blob's reason is that no
    // one stored it by this write.
    assert.match((await stored('fi-0001', 'none', null)) ?? '', /bl-0001 was not uploaded by this write/)
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a personal file\'s name and hash are committed to, and the coop\'s own are logged', () => {
  const stored = { file: 'fi-0002', blob: 'bl-0002', class: 'expense-receipt' as const, subject: sofia, type: 'image/png', size: 3, hash: 'ab' }
  const logged = committed(stored, 'ticket.png')
  assert.deepEqual(logged.name, { $personal: { field: 'blob.receipt.name', subject: sofia, value: 'ticket.png' } })
  assert.deepEqual(logged.hash, { $personal: { field: 'blob.receipt.bytes', subject: sofia, value: 'ab' } })
  assert.equal(committed({ ...stored, class: 'none', subject: null }, 'statutes.txt').name, 'statutes.txt')
})

test('as the app role, the coop\'s own files are their circle\'s readers\', a personal one its person\'s, its uploader\'s and a reading power\'s; its name and hash read through blob.held only for rows the reader reads', async () => {
  await app.connect()
  await db.query(`CREATE SCHEMA mandate`)
  await db.query(
    `CREATE FUNCTION mandate.may(actor text, power text, cents bigint, about text, day date) RETURNS boolean
     LANGUAGE sql STABLE RETURN actor = 'lea@test.example' AND power = 'approve-expense'`,
  )
  await db.query(`GRANT USAGE ON SCHEMA mandate TO cella_app`)
  await db.query(
    `CREATE FUNCTION mandate.covered(actor text, power text, day date) RETURNS text[]
     LANGUAGE sql STABLE RETURN CASE WHEN (power = 'read' AND actor <> 'anyone@test.example') OR mandate.may(actor, power, NULL, NULL, day) THEN ARRAY(SELECT id FROM circle.circle) ELSE '{}' END`,
  )
  await db.query(`INSERT INTO cella.authority (fn, covered, owner) VALUES ('mandate.may(text, text, bigint, text, date)', 'mandate.covered(text, text, date)', 'test') ON CONFLICT (one) DO UPDATE SET fn = excluded.fn, covered = excluded.covered, owner = excluded.owner`)
  await db.query(`INSERT INTO cella.reading (what, key, power, owner) VALUES ('file', 'expense-receipt', 'approve-expense', 'test')`)
  await add('fi-9001', 'bl-9001', 'none', null, camille)
  await add('fi-9002', 'bl-9002', 'expense-receipt', sofia, sofia)
  await add('fi-9003', 'bl-9003', 'payroll', sofia, camille)
  const ids = async (actor: string | null) => (await reading(actor, `SELECT id FROM file.file WHERE id LIKE 'fi-9%' ORDER BY id`)).map((r) => r.id)
  assert.deepEqual(await ids(null), [], 'no one signed in reads none')
  assert.deepEqual(await ids('anyone@test.example'), [], 'nor one who holds no read over the coop\'s circle')
  assert.deepEqual(await ids(sofia), ['fi-9001', 'fi-9002', 'fi-9003'])
  assert.deepEqual(await ids(camille), ['fi-9001', 'fi-9003'])
  assert.deepEqual(await ids('lea@test.example'), ['fi-9001', 'fi-9002'], 'a power registered for a class reads that class alone')
  assert.equal(await content(app, 'fi-9002', 'lea@test.example').then((c) => c?.name), 'x.pdf')
  assert.equal(await content(app, 'fi-9003', 'lea@test.example'), null, 'a file its reader may not read is none to them')
})
