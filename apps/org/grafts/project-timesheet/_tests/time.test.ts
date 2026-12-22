// A project's time as its Time form reads it, on a database holding the
// app's core, the project and timesheet feats and this graft: `time`
// answers the acting member's seats with their spans, so the form offers
// the circles they sat in on the day its entry names, never today's for
// a past day. Run by `cella test slice project-timesheet`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Analytics } from '@cella/org-analytics'
import { offering, sittingOn } from '@cella/org-circle/models'
import { time } from '../server/drivers/pg/booking.ts'

const db = new pg.Client()
const noor = 'noor@test.example'

// The port, releasing no cell: the burn is the e2e's (`analytics-shell`),
// and these reads are the seats'.
const none: Analytics = {
  catalog: async () => ({}),
  run: async () => ({ head: { n: 0, hash: null }, columns: [], rows: [], more: false, withheld: 0 }),
}

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Noor') ON CONFLICT DO NOTHING`, [noor])
  // She sat in Print until the 20th, and in Web from then on; the
  // project is Print's.
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('timed-print', 'Timed print'), ('timed-web', 'Timed web')`)
  await db.query(
    `INSERT INTO circle.member (circle, person, since, until) VALUES
       ('timed-print', $1, '2026-09-01', '2026-10-20'), ('timed-web', $1, '2026-10-20', NULL)`,
    [noor],
  )
  await db.query(`INSERT INTO project.project (id, title, started, archived, circle) VALUES ('timed-posters', 'Timed, posters', '2026-09-01', NULL, 'timed-print')`)
})

after(async () => {
  await db.end()
})

test('time answers the seats of a member whose seat moved, each with its span', async () => {
  const [t] = await time(none, db, ['timed-posters'], noor)
  assert.equal(t.today, '2026-10-24')
  assert.equal(t.circle, 'timed-print')
  assert.deepEqual(
    t.seats.filter((c) => c.id.startsWith('timed-')),
    [
      { id: 'timed-print', name: 'Timed print', spans: [{ since: '2026-09-01', until: '2026-10-20' }] },
      { id: 'timed-web', name: 'Timed web', spans: [{ since: '2026-10-20', until: null }] },
    ],
  )
})

test('a day before the move offers the circle seated then, the project’s first; today the new one alone', async () => {
  const [t] = await time(none, db, ['timed-posters'], noor)
  const offered = (day: string) => offering(sittingOn(t.seats, day), t.circle).map((c) => c.id)
  assert.deepEqual(offered('2026-10-15'), ['timed-print'])
  assert.deepEqual(offered('2026-10-19'), ['timed-print'])
  assert.deepEqual(offered(t.today), ['timed-web'])
  // A day she sat in none offers no Circle.
  assert.deepEqual(offered('2026-08-01'), [])
})

test('time read with no actor answers no seats', async () => {
  const [t] = await time(none, db, ['timed-posters'])
  assert.deepEqual(t.seats, [])
})
