// What the root circle's members hold, and what every person the org
// knows holds over their own, on a database holding the app's core, its
// circles, and the person and membership feats: a mandate granted to
// `person`, scoped `holder`, is held by anyone core's person knows, with
// no seat, over their own record alone, which `circle_person.may` reads
// directly now, opening no one else's rows (`circle_person.covered`); a
// mandate to the root circle's members (`members:<root>`) is held by an
// active member alone, on the seat their circle membership gives them,
// never by an invitee, who holds no such seat, nor by a suspended or a
// departed member, whose standing bars it from counting
// (`circle_person.counts`); and a mandate no one granted is held by no
// one. Run by `cella test slice membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const amina = 'amina@rights'
const ines = 'ines@rights'
const paul = 'paul@rights'
const lea = 'lea@rights'
let root = ''

const may = async (who: string, power: string, day = '2026-10-24', whose: string | null = null) =>
  (await db.query<{ m: boolean }>('SELECT circle_person.may($1, $2, NULL, NULL, $3, $4) AS m', [who, power, day, whose])).rows[0].m

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'ag', true) ON CONFLICT DO NOTHING`)
  root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Amina'), ($2, 'Inès'), ($3, 'Paul'), ($4, 'Léa')`, [amina, ines, paul, lea])
  await db.query(
    `INSERT INTO membership.member (address, status, since, suspended, exited) VALUES
       ($1, 'active', '2024-01-10', NULL, NULL), ($2, 'invited', NULL, NULL, NULL),
       ($3, 'exited', '2021-03-01', NULL, '2025-11-30'), ($4, 'suspended', '2022-06-01', '2026-01-10', NULL)`,
    [amina, ines, paul, lea],
  )
  // The root circle's seat a circle membership gives: an invitee, not
  // yet admitted, holds none.
  await db.query(
    `INSERT INTO circle.member (circle, person, since) VALUES ($1, $2, '2024-01-10'), ($1, $3, '2021-03-01'), ($1, $4, '2022-06-01')`,
    [root, amina, paul, lea],
  )
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, scope, "from") VALUES
       ('person', $1, 'keep-profile', 'm-2021-001/1', 'holder', '2021-03-01'),
       ($2, $1, 'draw-account', 'm-2021-001/2', NULL, '2021-03-01')`,
    [root, `members:${root}`],
  )
})

after(async () => {
  await db.end()
})

test('every person the org knows holds a mandate to person over their own record alone, with no seat; someone unknown holds none', async () => {
  for (const who of [amina, ines, paul, lea]) {
    assert.equal(await may(who, 'keep-profile', '2026-10-24', who), true, who)
    assert.equal(await may(who, 'keep-profile', '2026-10-24', null), false, `${who}, with no record named`)
  }
  assert.equal(await may('nobody@x', 'keep-profile', '2026-10-24', 'nobody@x'), false)
  const seats = await db.query('SELECT count(*)::int AS n FROM circle.seat WHERE member = $1', [ines])
  assert.equal(seats.rows[0].n, 0, 'an invitee holds no seat')
})

test('a mandate to the root circle\'s members is held by an active member on the seat their membership gives, not by an invitee, a suspended or a departed member', async () => {
  assert.equal(await may(amina, 'draw-account'), true)
  assert.equal(await may(ines, 'draw-account'), false, 'an invitee holds no seat in the root circle yet')
  assert.equal(await may(paul, 'draw-account'), false, 'he left')
  assert.equal(await may(paul, 'draw-account', '2025-06-01'), true, 'he was a member then')
  assert.equal(await may(lea, 'draw-account'), false, 'suspended, her seat does not count')
})

test('a mandate no one granted is held by no one, and a mandate grants only its power', async () => {
  assert.equal(await may(amina, 'log-time'), false)
  assert.equal(await may(amina, 'approve-time'), false)
})

test('a mandate to person, scoped holder, is read by may directly now, and opens no one else\'s rows', async () => {
  assert.equal(await may(amina, 'keep-profile', '2026-10-24', amina), true)
  const covered = (await db.query<{ c: string[] }>('SELECT circle_person.covered($1, $2, $3) AS c', [amina, 'keep-profile', '2026-10-24'])).rows[0].c
  assert.deepEqual(covered, [], 'a holder-scoped mandate opens no circle\'s rows')
})

test('withdraw, apply and erase register whose record each concerns, the member the payload names, so a mandate to person covers only the actor\'s own', async () => {
  for (const op of ['membership:member:withdraw', 'membership:member:apply', 'membership:member:erase']) {
    const { rows } = await db.query<{ whose: string | null }>('SELECT circle.whose($1, $2) AS whose', [op, { member: ines }])
    assert.equal(rows[0].whose, ines, op)
  }
  assert.equal(await may(ines, 'keep-profile', '2026-10-24', ines), true, 'Inès\'s mandate covers her own record')
  assert.equal(await may(amina, 'keep-profile', '2026-10-24', ines), false, 'and Amina\'s not Inès\'s')
})
