// A mark shows to a reader of either end, the other as Restricted, on a
// database holding the app's core, the membership and meeting feats and
// this graft: Yard's members Mira, seated in Hall, and Noor, a guest,
// came to Hall's meeting. Its marks, roll and quorum, and the meetings a
// member was marked at, read as a reader of Hall alone, show each member
// as Restricted and count Mira's mark, as a reader of Yard alone show
// the meeting as a Restricted row, and as a reader of both show each
// whole. A member reads their own membership whatever they hold, so no
// reader here is a member of the coop's membership; a reader of Hall
// holds the member role in the assembly, by which core's seats read,
// and their own seats in Hall are left out of the roll read here.The slice's other tests share the database,
// so this one keeps to circles, people, members and a meeting of its
// own. Run by `cella test slice meeting-membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { attended, marks } from '../server/drivers/pg/attendance.ts'
import { onMeeting } from '../server/drivers/pg/roll.ts'

const db = new pg.Client()
const hall = 'hall-reader@test.example'
const yard = 'yard-reader@test.example'
const both = 'both-reader@test.example'
const mira = 'reads-mira@test.example'
const noor = 'reads-noor@test.example'
const meeting = 'reads-hall-2099-11-02'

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

const marked = (actor: string) => reading(actor, async () => (await marks(db, [meeting]))[0].map(({ member, name, status, by }) => ({ member, name, status, by })))
const roll = (actor: string) =>
  reading(actor, async () => {
    const m = await onMeeting(db, meeting, null)
    return m && { roll: m.roll.filter((e) => e.member !== hall && e.member !== both).map(({ id, member, seated, status }) => ({ id, member, seated, status })), present: m.quorum.present }
  })
const meetings = (actor: string) => reading(actor, async () => (await attended(db, [mira]))[0])

before(async () => {
  await db.connect()
  // Hall's meeting, Mira seated in Hall and Noor not, both of Yard and
  // both marked present, and a reader of each circle and of both.
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('reads-hall', 'Hall'), ('reads-yard', 'Yard')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Hall reader'), ($2, 'Yard reader'), ($3, 'Both reader')`, [hall, yard, both])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('reads-hall-eye', 'reads-hall', 'Hall eye'), ('reads-yard-eye', 'reads-yard', 'Yard eye')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('reads-hall-eye', circle.assembly(), 'read', 'm-2026-331/1', '2026-01-01', 'reads-hall'),
       ('reads-yard-eye', circle.assembly(), 'read', 'm-2026-331/2', '2026-01-01', 'reads-yard')`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('reads-hall', $1, 'reads-hall-eye'), ('reads-yard', $2, 'reads-yard-eye'),
       ('reads-hall', $3, 'reads-hall-eye'), ('reads-yard', $3, 'reads-yard-eye')`,
    [hall, yard, both],
  )
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('member', circle.assembly(), 'Member') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES (circle.assembly(), $1, 'member'), (circle.assembly(), $2, 'member')`, [hall, both])
  // Members the root circle counts, so they read the structure.
  await db.query(
    `INSERT INTO membership.member (circle, address, status, since, shares) VALUES (circle.assembly(), $1, 'active', '2022-01-10', 1), (circle.assembly(), $2, 'active', '2022-01-10', 1)`,
    [hall, both],
  )
  await db.query(`INSERT INTO person.person (circle, address, name) VALUES ('reads-yard', $1, 'Mira'), ('reads-yard', $2, 'Noor')`, [mira, noor])
  await db.query(
    `INSERT INTO membership.member (circle, address, status, since, shares) VALUES ('reads-yard', $1, 'active', '2022-01-10', 1), ('reads-yard', $2, 'active', '2022-01-10', 1)`,
    [mira, noor],
  )
  await db.query(`INSERT INTO circle.member (circle, person) VALUES ('reads-hall', $1)`, [mira])
  await db.query(`INSERT INTO meeting.meeting (id, circle, title, at) VALUES ($1, 'reads-hall', 'Hall meeting', '2099-11-02 18:00')`, [meeting])
  await db.query(`INSERT INTO meeting_membership.attendance (meeting, member, status, by) VALUES ($1, $2, 'present', $2), ($1, $3, 'present', $3)`, [meeting, mira, noor])
})

after(async () => {
  await db.end()
})

test('a reader of the meeting alone reads each member as Restricted, their address, name and who marked never, and counts the seat present', async () => {
  const restricted = { member: null, name: null, status: 'present', by: null }
  assert.deepEqual(await marked(hall), [restricted, restricted])
  assert.deepEqual(
    await roll(hall),
    {
      roll: [
        { id: mira, member: mira, seated: true, status: 'present' },
        { id: null, member: null, seated: false, status: 'present' },
      ],
      present: 1,
    },
    "the seat is core's, and its mark reads; the guest is Restricted",
  )
  assert.deepEqual(await meetings(hall), [], 'a member they do not read lists them no meeting')
})

test('a reader of the member alone reads the meeting they were marked at as a Restricted row, its id and title never', async () => {
  assert.deepEqual(await meetings(yard), [{ meeting: null, title: null, at: null, status: 'present' }])
  assert.deepEqual(await marked(yard), [], 'a meeting they do not read shows them no mark')
  assert.equal(await roll(yard), null, 'nor its roll')
})

test('a reader of both ends reads each mark whole', async () => {
  assert.deepEqual(await marked(both), [
    { member: mira, name: 'Mira', status: 'present', by: mira },
    { member: noor, name: 'Noor', status: 'present', by: noor },
  ])
  assert.deepEqual((await roll(both))?.roll.map((e) => [e.member, e.seated]), [[mira, true], [noor, false]])
  assert.deepEqual(await meetings(both), [{ meeting, title: 'Hall meeting', at: '2099-11-02T18:00', status: 'present' }])
})
