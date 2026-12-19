// Motions tabled, on a database holding the app's core, the motion
// and meeting feats and this graft: an item tables a motion that
// exists, from its own meeting's agenda, and in a write one its member
// reads; the link reads where both its ends read; and it reads the
// meetings a motion is tabled at as its reader. Run by `cella test slice
// meeting-motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { sittings } from '../server/drivers/pg/tabled.ts'

const db = new pg.Client()
let item = 0

const refused = async (sql: string, values: unknown[], says: RegExp) => {
  await db.query('BEGIN')
  try {
    await assert.rejects(db.query(sql, values), (e: Error & { code?: string }) => {
      assert.equal(e.code, '09000', e.message)
      assert.match(e.message, says)
      return true
    })
  } finally {
    await db.query('ROLLBACK')
  }
}

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('coordination', 'Coordination') ON CONFLICT DO NOTHING`)
  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline)
     VALUES ('m-2026-011', 'coordination', 'camille@lanterne.example', 'Raise the day rate for 2027', 'consent', 'consent', '2026-10-12', '2026-11-09')`,
  )
  await db.query(
    `INSERT INTO meeting.meeting (id, circle, title, at) VALUES
       ('coordination-2026-10-12', 'coordination', 'Coordination', '2026-10-12 10:00'),
       ('coordination-2026-10-19', 'coordination', 'Coordination', '2026-10-19 10:00')`,
  )
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO meeting.item (meeting, pos, title) VALUES ('coordination-2026-10-12', 1, 'Rate card 2027') RETURNING id::text AS id`,
  )
  item = Number(rows[0].id)
})

after(async () => {
  await db.end()
})

test('an item tables a motion that exists', async () => {
  await db.query('BEGIN')
  await db.query(`INSERT INTO meeting_motion.tabled (item, meeting, motion) VALUES ($1, 'coordination-2026-10-12', 'm-2026-011')`, [item])
  await db.query('ROLLBACK')
  await refused(`INSERT INTO meeting_motion.tabled (item, meeting, motion) VALUES ($1, 'coordination-2026-10-12', 'm-2099-001')`, [item], /no motion m-2099-001/)
})

test('an item tables it from its own meeting\'s agenda', async () => {
  await refused(
    `INSERT INTO meeting_motion.tabled (item, meeting, motion) VALUES ($1, 'coordination-2026-10-19', 'm-2026-011')`,
    [item],
    new RegExp(`coordination-2026-10-19 has no item ${item}`),
  )
})

// Sacha holds `read` over every circle, and Noa none: in a write's
// transaction, which sees every circle, the trigger asks the member's own
// reading; outside one, as a seed's, it asks only that the motion exists.
test('in a write, an item tables a motion its member reads, never one they do not', async () => {
  const sacha = 'sacha@agenda.example'
  const noa = 'noa@agenda.example'
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO person.person (circle, address, name) VALUES (circle.assembly(), $1, 'Sacha'), (circle.assembly(), $2, 'Noa')`, [sacha, noa])
    await db.query('CREATE SCHEMA tabling')
    await db.query(
      `CREATE FUNCTION tabling.may(actor text, power text, cents bigint, about text, day date) RETURNS boolean
       LANGUAGE sql STABLE RETURN actor = '${sacha}' AND power = 'read'`,
    )
    await db.query(
      `CREATE FUNCTION tabling.covered(actor text, power text, day date) RETURNS text[]
       LANGUAGE sql STABLE RETURN CASE WHEN tabling.may(actor, power, NULL, NULL, day) THEN ARRAY(SELECT id FROM circle.circle) ELSE '{}' END`,
    )
    await db.query(
      `INSERT INTO cella.authority (fn, covered, owner) VALUES ('tabling.may(text, text, bigint, text, date)', 'tabling.covered(text, text, date)', 'test')
       ON CONFLICT (one) DO UPDATE SET fn = excluded.fn, covered = excluded.covered, owner = excluded.owner`,
    )
    const tables = async (actor: string, writing: boolean) => {
      await db.query('SAVEPOINT tabling')
      await db.query(`SELECT set_config('cella.actor', $1, true), set_config('cella.writing', $2, true)`, [actor, writing ? 'on' : ''])
      try {
        await db.query(`INSERT INTO meeting_motion.tabled (item, meeting, motion) VALUES ($1, 'coordination-2026-10-12', 'm-2026-011')`, [item])
        return null
      } catch (e) {
        return e as Error & { code?: string }
      } finally {
        await db.query('ROLLBACK TO SAVEPOINT tabling')
      }
    }
    assert.equal(await tables(sacha, true), null, 'one who reads it')
    const refused = await tables(noa, true)
    assert.equal(refused?.code, '09000')
    assert.equal(refused?.message, 'no motion m-2026-011 its member reads: table a motion of a circle they read')
    assert.ok(!refused?.message.includes('Raise the day rate'), 'the refusal names no title')
    assert.equal(await tables(noa, false), null, 'outside a write, as a seed')
  } finally {
    await db.query('ROLLBACK')
  }
})

// The link keeps no circle and reads where its item and its motion both
// read: Noa, who reads coordination alone, reads no tabling of Brand's
// motion on coordination's agenda through its table, and core's
// `circle.linked` tells her its item tables one, which the reads show as
// Restricted; Sacha, who reads every circle, reads it; Ivo, who reads
// none, is told nothing.
test('the link reads where both its ends read, and circle.linked names an item\'s motion to a reader of the item alone', async () => {
  const sacha = 'sacha@agenda.example'
  const noa = 'noa@agenda.example'
  const ivo = 'ivo@agenda.example'
  await db.query('BEGIN')
  try {
    assert.equal((await db.query(`SELECT column_name FROM information_schema.columns WHERE table_schema = 'meeting_motion' AND table_name = 'tabled' AND column_name = 'circle'`)).rowCount, 0, 'no circle of its own')
    await db.query(`INSERT INTO circle.circle (id, name) VALUES ('brand', 'Brand') ON CONFLICT DO NOTHING`)
    await db.query(
      `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline)
       VALUES ('m-2026-016', 'brand', 'camille@lanterne.example', 'Send all of Brand''s print to one printer', 'consent', 'consent', '2026-10-05', '2026-11-09')`,
    )
    await db.query(`INSERT INTO meeting_motion.tabled (item, meeting, motion) VALUES ($1, 'coordination-2026-10-12', 'm-2026-016')`, [item])
    await db.query('CREATE SCHEMA reading')
    await db.query('GRANT USAGE ON SCHEMA reading TO cella_app')
    await db.query(
      `CREATE FUNCTION reading.covered(actor text, power text, day date) RETURNS text[]
       LANGUAGE sql STABLE RETURN CASE WHEN power <> 'read' THEN '{}'::text[]
         WHEN actor = '${sacha}' THEN ARRAY(SELECT id FROM circle.circle)
         WHEN actor = '${noa}' THEN ARRAY['coordination'] ELSE '{}'::text[] END`,
    )
    await db.query(
      `CREATE FUNCTION reading.may(actor text, power text, cents bigint, about text, day date) RETURNS boolean
       LANGUAGE sql STABLE RETURN about = ANY (reading.covered(actor, power, day))`,
    )
    await db.query(
      `INSERT INTO cella.authority (fn, covered, owner) VALUES ('reading.may(text, text, bigint, text, date)', 'reading.covered(text, text, date)', 'test')
       ON CONFLICT (one) DO UPDATE SET fn = excluded.fn, covered = excluded.covered, owner = excluded.owner`,
    )
    const as = async (actor: string) => {
      await db.query('SAVEPOINT reading')
      try {
        await db.query('SET LOCAL ROLE cella_app')
        await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
        const links = (await db.query<{ motion: string }>(`SELECT motion FROM meeting_motion.tabled WHERE item = $1`, [item])).rows.map((r) => r.motion)
        const told = (await db.query<{ motion: string }>(`SELECT motion FROM circle.linked(NULL::meeting_motion.tabled) WHERE item = $1`, [item])).rows.map((r) => r.motion)
        return { links, told }
      } finally {
        await db.query('ROLLBACK TO SAVEPOINT reading')
      }
    }
    assert.deepEqual(await as(sacha), { links: ['m-2026-016'], told: ['m-2026-016'] }, 'one who reads both ends')
    assert.deepEqual(await as(noa), { links: [], told: ['m-2026-016'] }, 'one who reads the item alone')
    assert.deepEqual(await as(ivo), { links: [], told: [] }, 'one who reads neither')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('the meetings a motion is tabled at read as their reader: one who reads none of Coordination\'s meetings reads none', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO meeting_motion.tabled (item, meeting, motion) VALUES ($1, 'coordination-2026-10-12', 'm-2026-011')`, [item])
    assert.deepEqual((await sittings(db, ['m-2026-011']))[0].map((s) => s.meeting), ['coordination-2026-10-12'])
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', 'nobody@lanterne.example', true)`)
    assert.deepEqual(await sittings(db, ['m-2026-011']), [[]])
  } finally {
    await db.query('ROLLBACK')
  }
})
