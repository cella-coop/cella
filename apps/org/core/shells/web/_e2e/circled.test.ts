// A body's save and a comment are judged over their record's own circle,
// end to end on a seeded Lanterne: every slice's body save and comment
// registers how its record's circle is read from the record; and a
// handler that named another circle than the record's in its payload,
// one where its actor holds `discuss` and not the record's, has its task's
// body saved, and a comment on it resolved, refused, the reason naming the
// task's own circle. Lanterne's participants discuss in every circle, so
// each write first narrows the participant's mandate to the circle of the
// seat, as a coop whose members discuss only where they sit would have
// it, and every write is rolled back, settled or not. Run by `cella test
// e2e circled`.
// covers: core task

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { write, type Borrow, type Db, type Deps } from '@cella/org-db'
import { sign } from './lanterne.ts'

const su = new pg.Client()

// Someone of Lanterne with a device who sits in a circle other than a
// task's and not in the task's, and a root comment on that task.
type Found = { person: string; task: string; own: string; other: string; comment: string }
let found: Found

before(async () => {
  await su.connect()
  const { rows } = await su.query<Found>(
    `SELECT p.address AS person, t.id AS task, t.circle AS own, d.id AS other, k.id::text AS comment
     FROM task.task t
     JOIN task.comment k ON k.task = t.id AND k.parent IS NULL
     CROSS JOIN person.person p
     CROSS JOIN circle.circle d
     WHERE d.id <> t.circle
       AND circle_person.sits_in(p.address, d.id, cella.verdict_date())
       AND NOT circle_person.sits_in(p.address, t.circle, cella.verdict_date())
     ORDER BY p.address, t.id, d.id, k.id`,
  )
  const signs = rows.filter((r) => {
    try {
      sign(r.person)
      return true
    } catch {
      return false
    }
  })
  assert.ok(signs.length > 0, 'Lanterne holds someone who sits in one circle and not in a task\'s')
  found = signs[0]
})

after(async () => {
  await su.end()
})

// A write in a transaction that is always rolled back.
const rolled: Borrow = async (fn) => {
  await su.query('BEGIN')
  try {
    return await fn(su)
  } finally {
    await su.query('ROLLBACK')
  }
}
const as = (actor: string): Deps => ({ db: su, borrow: rolled, actor, sign: sign(actor) })

// The participant's `discuss` narrowed to the other circle, inside the
// write, past the triggers that keep a mandate as granted, so its actor
// discusses in the other circle and not the task's.
const narrowed = async (db: Db) => {
  await db.query(`SET LOCAL session_replication_role = replica`)
  await db.query(`UPDATE circle.mandate SET scope = $1 WHERE grantee = 'participant' AND power = 'discuss'`, [found.other])
  await db.query(`SET LOCAL session_replication_role = origin`)
  const { rows } = await db.query<{ own: boolean; other: boolean }>(
    `SELECT circle_person.may($1, 'discuss', NULL, $2, cella.verdict_date()) AS own,
            circle_person.may($1, 'discuss', NULL, $3, cella.verdict_date()) AS other`,
    [found.person, found.own, found.other],
  )
  assert.deepEqual(rows[0], { own: false, other: true }, `${found.person} discusses in ${found.other} and not in ${found.own}`)
}

test('every body\'s save and every comment registers how its record\'s circle is read from the record', async () => {
  const { rows } = await su.query<{ op: string }>(
    `SELECT p.op FROM cella.power p
     WHERE (p.op ~ ':body:save' OR p.op ~ ':comment:(post|resolve|react)$')
       AND NOT EXISTS (SELECT FROM circle_person.owning o WHERE o.op = p.op)
     ORDER BY 1`,
  )
  assert.deepEqual(rows.map((r) => r.op), [])
  const { rows: registered } = await su.query<{ n: number }>(`SELECT count(*)::int AS n FROM circle_person.owning`)
  assert.ok(registered[0].n >= 24, `${registered[0].n} ops registered`)
})

test('a task\'s body saved with another circle in its payload is refused over the task\'s own circle', async () => {
  const { person, task, own, other } = found
  const out = await write(as(person), {
    op: 'task:body:save',
    request: {},
    state: async (tx) => (await narrowed(tx), { task, circle: other }),
    payload: (v) => ({ ...v, snapshot: '', base: '', replaced: '', contributors: [] }),
  })
  assert.equal(out.state, 'refused', `${person} saved ${task} of ${own} by naming ${other}`)
  assert.match(out.state === 'refused' ? out.reason : '', new RegExp(`\\b${own}\\b`))
})

test('a comment on a task resolved with another circle in its payload is refused over the task\'s own circle', async () => {
  const { person, task, own, other, comment } = found
  const out = await write(as(person), {
    op: 'task:comment:resolve',
    request: {},
    state: async (tx) => (await narrowed(tx), { comment: Number(comment), task, circle: other }),
    payload: (v) => ({ ...v, resolved: true }),
  })
  assert.equal(out.state, 'refused', `${person} resolved a comment on ${task} of ${own} by naming ${other}`)
  assert.match(out.state === 'refused' ? out.reason : '', new RegExp(`\\b${own}\\b`))
})
