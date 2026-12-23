// A proposal's body (`server/drivers/pg/005-body.sql`), on a database holding the app's
// core and this feat, in a transaction rolled back after: saved only by
// whoever reads the proposal, never by one who may discuss in its circle
// alone, the refusal naming the circle. Run by `cella test slice proposal`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const sacha = 'sacha@bodied.example'
const noa = 'noa@bodied.example'

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`INSERT INTO person.person (circle, address, name) VALUES (circle.assembly(), $1, 'Sacha'), (circle.assembly(), $2, 'Noa')`, [sacha, noa])
  const ag = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  await db.query(`SELECT proposal.fold_draft($1)`, [{
    n: 1, op: 'proposal:proposal:draft', actor: sacha, date: '2041-01-10', cause: null,
    payload: { proposal: 'p-9101', circle: ag, joint: null, created: '2041-01-10', title: { $commit: 'cd'.repeat(32) } },
  }])
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a proposal\'s body is saved by whoever reads it, never by one who does not', async () => {
  const { circle } = (await db.query<{ circle: string }>(`SELECT circle FROM proposal.proposal WHERE id = 'p-9101'`)).rows[0]
  // Sacha alone holds `read`, over every circle.
  await db.query('CREATE SCHEMA bodied')
  await db.query(
    `CREATE FUNCTION bodied.may(actor text, power text, cents bigint, about text, day date) RETURNS boolean
     LANGUAGE sql STABLE RETURN actor = '${sacha}' AND power = 'read'`,
  )
  await db.query(
    `CREATE FUNCTION bodied.covered(actor text, power text, day date) RETURNS text[]
     LANGUAGE sql STABLE RETURN CASE WHEN bodied.may(actor, power, NULL, NULL, day) THEN ARRAY(SELECT id FROM circle.circle) ELSE '{}' END`,
  )
  await db.query(
    `INSERT INTO cella.authority (fn, covered, owner) VALUES ('bodied.may(text, text, bigint, text, date)', 'bodied.covered(text, text, date)', 'test')
     ON CONFLICT (one) DO UPDATE SET fn = excluded.fn, covered = excluded.covered, owner = excluded.owner`,
  )
  // As a write's transaction does, which sees every proposal, and as the
  // role guards run as: the guard asks the saver's own reading.
  await db.query(`SELECT set_config('cella.writing', 'on', true)`)
  const legible = async (actor: string) => {
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    await db.query('SET LOCAL ROLE cella_guards')
    try {
      return (await db.query<{ r: string | null }>('SELECT proposal.legible($1) AS r', [{ proposal: 'p-9101' }])).rows[0].r
    } finally {
      await db.query('RESET ROLE')
    }
  }
  assert.equal(await legible(sacha), null, 'one who reads it')
  assert.equal(
    await legible(noa),
    `a body's save is by someone who does not read this proposal of ${circle}; a mandate there that reads it would allow it`,
  )
  await db.query(`SELECT set_config('cella.actor', '', true), set_config('cella.writing', 'off', true)`)
})
