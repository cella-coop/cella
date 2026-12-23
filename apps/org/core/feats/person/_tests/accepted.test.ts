// The algorithms a scope accepts, through person's keyring, its devices'
// enrolment and the notary: a scope accepting Ed25519 alone refuses a P-256
// enrolment, naming it; an algorithm past its last day, judged by the
// write's verdict date and never the clock, refuses a new write signed in
// it, while every entry it signed before stays valid and a fold replays its
// enrolment; and the list never leaves a scope accepting none. Run by
// `cella test slice person`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer, type Signer } from '@cella/org-sign'
import { enrolDevice } from '../server/api/index.ts'

const enrol = single(enrolDevice)

const db = new pg.Client()
const scope = 'accepts.example'
const dominique = 'dominique@accepts.example'
const laptop = fixture(dominique, 'laptop')
const key = fixture(dominique, 'key', 'p256')
const as = (sign: Signer): Deps => ({ db, actor: dominique, sign })
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)
const on = (day: string) => db.query(`SET cella.clock = '${day}'`)

before(async () => {
  await db.connect()
  // Every actor holds every power, and every feature is enabled
  // everywhere, in place of core's guards, which read seats, mandates and
  // a layout this test does not make; person's own keyring and guards
  // judge every write.
  for (const fn of ['circle_person.empowered(jsonb)', 'circle.enabling(jsonb)']) {
    await db.query(`DELETE FROM cella.guard WHERE fn = to_regprocedure($1)`, [fn])
  }
  await on('2026-10-24')
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'ag', true) ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Dominique')`, [dominique])
  await db.query(`INSERT INTO person.device (circle, key, alg, address, label, enrolled) VALUES ('ag', decode($1, 'hex'), 'ed25519', $2, 'laptop', '2026-10-01')`, [(await laptop).key, dominique])
})

after(async () => {
  await db.query(`SELECT cella.accept('p256', NULL)`)
  await db.end()
})

test('a scope accepts Ed25519 and P-256 as it is made, neither with a last day', async () => {
  const { rows } = await db.query<{ alg: string; until: string | null }>('SELECT alg, until FROM cella.accepted ORDER BY alg')
  assert.deepEqual(rows, [
    { alg: 'ed25519', until: null },
    { alg: 'p256', until: null },
  ])
})

test('a scope accepting Ed25519 alone refuses a P-256 enrolment, naming it, whichever write reaches the table', async () => {
  await db.query(`SELECT cella.refuse('p256')`)
  const p256 = await key
  const refused = await enrol({ address: dominique, label: 'security key', key: p256.key, alg: 'p256' }, as(signer(scope, dominique, laptop)))
  assert.match(reason(refused), /^device [0-9a-f]{16} is a p256 key, and this scope accepts no p256 key: enrol a key in an algorithm it accepts, ed25519$/)
  await db.query('BEGIN')
  await assert.rejects(
    db.query(`INSERT INTO person.device (circle, key, alg, address, label, enrolled) VALUES ('ag', decode($1, 'hex'), 'p256', $2, 'planted', '2026-10-24')`, [p256.key, dominique]),
    (e: { code?: string; message: string }) => e.code === '09000' && /this scope accepts no p256 key/.test(e.message),
  )
  await db.query('ROLLBACK')
  // An Ed25519 key is enrolled as before.
  const tablet = await fixture(dominique, 'tablet')
  const enrolled = await enrol({ address: dominique, label: 'tablet', key: tablet.key, alg: 'ed25519' }, as(signer(scope, dominique, laptop)))
  assert.equal(enrolled.state, 'settled', reason(enrolled))
  await db.query(`SELECT cella.accept('p256', NULL)`)
})

test('an algorithm past its last day refuses a new write signed in it, by the verdict date, and every older entry stays valid', async () => {
  const p256 = await key
  const enrolled = await enrol({ address: dominique, label: 'security key', key: p256.key, alg: 'p256' }, as(signer(scope, dominique, laptop)))
  assert.equal(enrolled.state, 'settled', reason(enrolled))

  // Its last day is long past by the clock on the wall, and is the
  // verdict date: a write signed in it on that day is accepted.
  await db.query(`SELECT cella.accept('p256', '2026-10-24')`)
  const phone = await fixture(dominique, 'phone')
  const signed = await enrol({ address: dominique, label: 'phone', key: phone.key, alg: 'ed25519' }, as(signer(scope, dominique, key)))
  assert.equal(signed.state, 'settled', reason(signed))

  // The day after, the same device's write is refused, saying what to do.
  await on('2026-10-25')
  const watch = await fixture(dominique, 'watch')
  const late = await enrol({ address: dominique, label: 'watch', key: watch.key, alg: 'ed25519' }, as(signer(scope, dominique, key)))
  assert.match(reason(late), /^device [0-9a-f]{16} signs in p256, and this scope accepts no p256 key after 2026-10-24: enrol a key in an algorithm it accepts, ed25519$/)
  const ed = await enrol({ address: dominique, label: 'watch', key: watch.key, alg: 'ed25519' }, as(signer(scope, dominique, laptop)))
  assert.equal(ed.state, 'settled', reason(ed))

  // What the P-256 device signed before stays in the log, and verifies.
  const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM cella.receipt WHERE device = decode($1, 'hex')`, [p256.key])
  assert.equal(rows[0]?.n, 1)
  const { rows: verified } = await db.query<{ ok: boolean }>('SELECT cella.verify_log() AS ok')
  assert.equal(verified[0]?.ok, true)
  await on('2026-10-24')
  await db.query(`SELECT cella.accept('p256', NULL)`)
})

test('a fold replays an enrolment in an algorithm the scope no longer accepts, as the log holds it', async () => {
  await db.query(`SELECT cella.refuse('p256')`)
  const replayed = 'aa'.repeat(16)
  const point = `02${replayed}${replayed}`
  const entry = { n: 90, op: 'person:device:enrol', actor: dominique, date: '2026-10-24', cause: null, payload: { address: dominique, key: point, alg: 'p256', label: { $commit: '9'.repeat(64) }, by: (await laptop).key, enrolled: '2026-10-24' } }
  await db.query('BEGIN')
  await assert.rejects(db.query('SELECT person.fold_enrol($1)', [entry]), /this scope accepts no p256 key/)
  await db.query('ROLLBACK')
  await db.query('BEGIN')
  await db.query(`SET LOCAL cella.folding = on`)
  await db.query('SELECT person.fold_enrol($1)', [entry])
  const { rows } = await db.query<{ alg: string }>(`SELECT alg FROM person.device WHERE key = decode($1, 'hex')`, [point])
  assert.deepEqual(rows, [{ alg: 'p256' }])
  await db.query('ROLLBACK')
  await db.query(`SELECT cella.accept('p256', NULL)`)
})

test('the list never leaves a scope accepting none', async () => {
  await db.query(`SELECT cella.refuse('p256')`)
  await db.query('BEGIN')
  await assert.rejects(db.query(`SELECT cella.refuse('ed25519')`), /this would leave the scope accepting no algorithm on 2026-10-24: accept another first/)
  await db.query('ROLLBACK')
  await db.query('BEGIN')
  await assert.rejects(db.query(`SELECT cella.accept('ed25519', '2026-10-23')`), /this would leave the scope accepting no algorithm on 2026-10-24/)
  await db.query('ROLLBACK')
  await assert.rejects(db.query(`SELECT cella.refuse('p256')`), /this scope accepts no p256 already: it accepts ed25519/)
  await db.query(`SELECT cella.accept('p256', NULL)`)
})
