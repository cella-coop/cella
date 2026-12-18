// project-timesheet's reads as their reader, on a database holding the
// app's core, the project and timesheet feats and this graft. A booking
// shows to a reader of either end, the other as Restricted: Desk's
// project holds an entry of Desk's and one of Yard's, so the project's
// latest entries, read as a reader of Desk alone, show Yard's entry as a
// Restricted row after the one they read, its day, member, hours and kind
// never, and its time by member only the member they read; the Project
// column, read as a reader of Yard alone, names Desk's project Restricted,
// with no id, and the project's page shows them no entry, the project
// being none they read; and a reader of both reads each whole. Time is
// read by whoever approves it, never by `read`, and a member reads their
// own entries whatever they hold, so each reader here approves time in
// their circles and none logged an entry. Each file runs on a database
// of its own. Run by `cella test slice project-timesheet`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Analytics } from '@cella/org-analytics'
import { projectOf, time } from '../server/drivers/pg/booking.ts'

const db = new pg.Client()
const desk = 'desk-reader@test.example'
const yard = 'yard-reader@test.example'
const both = 'both-reader@test.example'
const ada = 'reads-ada@test.example'
const omar = 'reads-omar@test.example'
// The port, releasing no cell: the burn it releases is the e2e's
// (`analytics-shell`), and these reads are the bookings'.
const none: Analytics = {
  catalog: async () => ({}),
  run: async () => ({ head: { n: 0, hash: null }, columns: [], rows: [], more: false, withheld: 0 }),
}

// What `read` gives `actor` on the app's role, in a transaction rolled
// back.
async function reading<T>(actor: string, read: () => Promise<T>): Promise<T> {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    return await read()
  } finally {
    await db.query('ROLLBACK')
  }
}

const spent = async () => {
  const t = (await time(none, db, ['reads-desk-site']))[0]
  return { members: t.members.map((m) => [m.member, m.hours]), entries: t.entries }
}
const project = (actor: string) => reading(actor, spent)
const column = (actor: string) =>
  reading(actor, async () => (await db.query(`SELECT id, project, project_id FROM (${projectOf}) x WHERE id = '9802'`)).rows)

before(async () => {
  await db.connect()
  // Desk's project, with an entry of Desk's and one of Yard's booked to
  // it, and a reader of each circle and of both, each reading the
  // records and approving the time of theirs.
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('reads-desk', 'Desk'), ('reads-yard', 'Yard')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Desk reader'), ($2, 'Yard reader'), ($3, 'Both reader')`, [desk, yard, both])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('reads-desk-eye', 'reads-desk', 'Desk eye'), ('reads-yard-eye', 'reads-yard', 'Yard eye')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('reads-desk-eye', circle.assembly(), 'read', 'm-2026-331/1', '2026-01-01', 'reads-desk'),
       ('reads-desk-eye', circle.assembly(), 'approve-time', 'm-2026-331/2', '2026-01-01', 'reads-desk'),
       ('reads-yard-eye', circle.assembly(), 'read', 'm-2026-331/3', '2026-01-01', 'reads-yard'),
       ('reads-yard-eye', circle.assembly(), 'approve-time', 'm-2026-331/4', '2026-01-01', 'reads-yard')`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('reads-desk', $1, 'reads-desk-eye'), ('reads-yard', $2, 'reads-yard-eye'),
       ('reads-desk', $3, 'reads-desk-eye'), ('reads-yard', $3, 'reads-yard-eye')`,
    [desk, yard, both],
  )
  await db.query(`INSERT INTO person.person (circle, address, name) VALUES ('reads-desk', $1, 'Ada'), ('reads-yard', $2, 'Omar')`, [ada, omar])
  await db.query(`INSERT INTO project.project (circle, id, title, started) VALUES ('reads-desk', 'reads-desk-site', 'Desk, site', '2026-09-01')`)
  await db.query(
    `INSERT INTO timesheet.entry (circle, id, member, day, minutes, billable) VALUES
       ('reads-desk', 9801, $1, '2026-10-20', 120, true),
       ('reads-yard', 9802, $2, '2026-10-21', 90, false)`,
    [ada, omar],
  )
  await db.query(`INSERT INTO project_timesheet.booking (entry, project) VALUES (9801, 'reads-desk-site'), (9802, 'reads-desk-site')`)
})

after(async () => {
  await db.end()
})

const adas = { id: '9801', member: ada, day: '2026-10-20', hours: 2, billable: true }
const omars = { id: '9802', member: omar, day: '2026-10-21', hours: 1.5, billable: false }

test("a reader of the project alone reads Yard's entry as a Restricted row after the one they read, and its time by member of theirs alone", async () => {
  assert.deepEqual(await project(desk), {
    members: [[ada, 2]],
    entries: [adas, { id: null, member: null, day: null, hours: null, billable: null }],
  })
})

test('a reader of the entry alone reads its project as Restricted, its id and title never, and no entry of a project they do not read', async () => {
  assert.deepEqual(await column(yard), [{ id: '9802', project: 'Restricted', project_id: null }], 'the Project column names it Restricted, with no id')
  assert.deepEqual(await project(yard), { members: [], entries: [] })
})

test('a reader of both ends reads each booking whole', async () => {
  assert.deepEqual(await column(both), [{ id: '9802', project: 'Desk, site', project_id: 'reads-desk-site' }])
  const whole = { members: [[ada, 2], [omar, 1.5]], entries: [omars, adas] }
  assert.deepEqual(await project(both), whole)
  assert.deepEqual(await spent(), whole, 'read whole, as no reader at all, the same')
})
