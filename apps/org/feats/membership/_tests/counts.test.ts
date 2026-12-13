// Whose seat counts, on a database holding the app's core, its circles,
// and the person and membership feats: any person may hold a seat, and only the
// assembly's asks an active membership; a member suspended or gone holds
// none that counts from that day, a past day reading the same whatever
// moves after it, and someone the coop does not know holds none at
// all. Run by `cella test slice membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const lea = 'lea@counts'
const ines = 'ines@counts'
const chloe = 'chloe@counts'
const paul = 'paul@counts'
let root = ''

const counts = async (person: string, circle: string, day = '2026-10-24') =>
  (await db.query<{ c: boolean }>('SELECT circle_person.counts($1, $2, $3) AS c', [person, circle, day])).rows[0].c

before(async () => {
  await db.connect()
  // The slice's tests share one database: what this one makes, it undoes.
  await db.query('BEGIN')
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'ag', true) ON CONFLICT DO NOTHING`)
  root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('counts-web', 'Web')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Léa'), ($2, 'Inès'), ($3, 'Chloé'), ($4, 'Paul')`, [lea, ines, chloe, paul])
  await db.query(
    `INSERT INTO membership.member (address, status, since, suspended, exited) VALUES
       ($1, 'active', '2024-01-10', NULL, NULL), ($2, 'invited', NULL, NULL, NULL),
       ($3, 'suspended', '2022-01-10', '2026-10-01', NULL), ($4, 'exited', '2021-03-01', NULL, '2025-11-30')`,
    [lea, ines, chloe, paul],
  )
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('an active member\'s seat counts anywhere', async () => {
  assert.equal(await counts(lea, root), true)
  assert.equal(await counts(lea, 'counts-web'), true)
})

test('a person who is no member sits in a working circle, and not in the assembly', async () => {
  assert.equal(await counts(ines, 'counts-web'), true)
  assert.equal(await counts(ines, root), false)
})

test('a member suspended or gone holds no seat that counts from that day, and did before it', async () => {
  assert.equal(await counts(chloe, 'counts-web'), false)
  assert.equal(await counts(chloe, 'counts-web', '2026-09-30'), true)
  assert.equal(await counts(paul, 'counts-web'), false)
  assert.equal(await counts(paul, root, '2025-11-29'), true)
})

test('someone the coop does not know holds no seat that counts', async () => {
  assert.equal(await counts('nobody@counts', 'counts-web'), false)
})

// Rose's moves, each as its entry folds (`server/drivers/pg/017-folds.sql`), as her
// handlers set them.
const rose = 'rose@counts'
const moved = async (n: number, op: string, date: string) =>
  db.query('SELECT membership.fold_ending($1)', [{ n, op, actor: rose, date, cause: null, payload: { member: rose, motion: `m-${n}` } }])

test('a seat\'s reading for a past day is the same before and after its holder leaves', async () => {
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Rose')`, [rose])
  await db.query(`INSERT INTO membership.member (address, status, since, invited) VALUES ($1, 'active', '2024-03-01', '2024-01-01')`, [rose])
  await moved(1, 'membership:member:suspend', '2025-03-01')
  await moved(2, 'membership:member:reinstate', '2025-04-01')
  // Invited, before her admission; inside her suspension, since lifted;
  // and after it.
  const reads = async () => Promise.all(['2024-02-01', '2025-03-15', '2025-05-01'].map((d) => counts(rose, 'counts-web', d)))
  assert.deepEqual(await reads(), [true, false, true])
  await moved(3, 'membership:member:exclude', '2025-10-01')
  assert.deepEqual(await reads(), [true, false, true], 'her exit changes no day before it')
  assert.equal(await counts(rose, 'counts-web', '2025-10-01'), false)
})
