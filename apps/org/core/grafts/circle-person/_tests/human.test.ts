// Human-only commands, on a database holding the app's core: which
// commands only a person makes is the coop's, a rule of its assembly's
// copied into `circle.human_only`; `circle_person.reserved` refuses an
// agent one a rule in force on the day makes human-only, naming the rule
// and never a person, and lets a person, or a command no rule names, pass;
// its guard, `circle_person.human`, attaches to every command with a fold,
// a power or none. Run by `cella test slice circle-person`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const ana = 'ana@human'
const bot = 'bot@human'

const reserved = async (actor: string, op: string, day: string) =>
  (await db.query<{ r: string | null }>('SELECT circle_person.reserved($1, $2, $3) AS r', [actor, op, day])).rows[0].r

before(async () => {
  await db.connect()
  // The slice's tests share one database: what this one makes, it undoes.
  await db.query('BEGIN')
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Ana')`, [ana])
  await db.query(`INSERT INTO person.person (address, kind, name) VALUES ($1, 'agent', 'Bot')`, [bot])
  await db.query(
    `INSERT INTO circle.human_only (policy, command, "from", until, revoked) VALUES
       ('m-2026-091/1', 'motion:motion:vote', '2026-01-01', '2026-12-01', NULL),
       ('m-2026-091/2', 'bill:bill:pay', '2026-01-01', NULL, '2026-06-01')`,
  )
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('an agent\'s command a rule in force makes human-only is refused, naming the rule', async () => {
  const why = await reserved(bot, 'motion:motion:vote', '2026-10-24')
  assert.match(why!, /motion:motion:vote is a command only a person makes, by the coop's rule m-2026-091\/1, and the actor is an agent/)
  assert.match(why!, /a person makes it, or a motion of the assembly ending m-2026-091\/1 lets an agent make it/)
  assert.ok(!why!.includes(bot), 'it names no person')
  assert.match((await reserved(bot, 'bill:bill:pay', '2026-05-31'))!, /by the coop's rule m-2026-091\/2/)
})

test('a person, a command no rule names, and a day outside the rule\'s pass', async () => {
  assert.equal(await reserved(ana, 'motion:motion:vote', '2026-10-24'), null, 'a person makes it')
  assert.equal(await reserved(bot, 'expense:expense:approve', '2026-10-24'), null, 'cella keeps nothing from an agent of its own')
  assert.equal(await reserved(bot, 'motion:motion:vote', '2025-12-31'), null, 'before the rule applies')
  assert.equal(await reserved(bot, 'motion:motion:vote', '2026-12-01'), null, 'once it ends')
  assert.equal(await reserved(bot, 'bill:bill:pay', '2026-06-01'), null, 'once it is revoked')
})

test('a revoked human-only command stays revoked', async () => {
  await db.query('SAVEPOINT kept')
  await assert.rejects(db.query(`UPDATE circle.human_only SET revoked = NULL WHERE policy = 'm-2026-091/2'`), /stays revoked/)
  await db.query('ROLLBACK TO SAVEPOINT kept')
})

test('the guard attaches to every command with a fold, those folded later too', async () => {
  const { rows } = await db.query<{ op: string }>(
    `SELECT DISTINCT f.op FROM cella.fold f
     WHERE NOT EXISTS (SELECT FROM cella.guard g WHERE g.op = f.op AND g.fn = 'circle_person.human(jsonb)'::regprocedure)`,
  )
  assert.deepEqual(rows, [])
  await db.query(`INSERT INTO cella.fold (op, owner, version, fn, since) VALUES ('human:test:fold', 'circle-person', 1, 'circle_person.human(jsonb)', 1)`)
  const { rowCount } = await db.query(`SELECT FROM cella.guard WHERE op = 'human:test:fold' AND fn = 'circle_person.human(jsonb)'::regprocedure`)
  assert.equal(rowCount, 1)
})
