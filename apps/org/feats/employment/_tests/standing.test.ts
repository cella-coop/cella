// Employment's standing, on a database holding only the app's core, the
// person feat and this one, asked as core asks it, through
// `circle_person.counts`: the circle membership a hire gave counts from
// the contract's first day to its last and no longer, so a lapsed fixed
// term's does not; another circle membership of theirs in that circle, a
// plain one or a lead's tenure there, still counts; a circle membership
// no hire gave, and the root circle's, it never bars. Run by `cella test
// slice employment`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const ines = 'ines@standing.example'
const paul = 'paul@standing.example'
const yusuf = 'yusuf@standing.example'
const chloe = 'chloe@standing.example'

const one = async <R>(sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0] as R
const counts = async (person: string, circle: string, day: string) =>
  (await one<{ c: boolean }>('SELECT circle_person.counts($1, $2, $3) AS c', [person, circle, day])).c
const why = async (person: string, circle: string, day: string) =>
  (await one<{ r: string | null }>('SELECT employment.standing($1, $2, $3) AS r', [person, circle, day])).r

// A worker, and the circle membership of `circle` their hire gave, from
// the day it was recorded.
const hired = async (address: string, contract: string, start: string, until: string | null, circle: string) => {
  const { id } = await one<{ id: string }>(
    `INSERT INTO circle.member (circle, person, since) VALUES ($1, $2, $3) RETURNING id`,
    [circle, address, start],
  )
  await db.query(
    `INSERT INTO employment.worker (address, name, job, contract, start, until, minutes, hired, membership)
     VALUES ($1, 'Someone', 'worker', $2, $3, $4, 2100, $3, $5)`,
    [address, contract, start, until, id],
  )
}

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web'), ('brand', 'Brand') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('lead', '*', 'Circle lead')`)
  for (const [address, name] of [[ines, 'Inès'], [paul, 'Paul'], [yusuf, 'Yusuf'], [chloe, 'Chloé']]) {
    await db.query('INSERT INTO person.person (address, name) VALUES ($1, $2)', [address, name])
  }
  // Inès on a fixed term of six months in Web; Paul gone from Brand on 30
  // November 2025, a member of it by a motion too; Yusuf, whose fixed
  // term in Web lapsed, leads it; Chloé, no worker, a member of Web.
  await hired(ines, 'fixed-term', '2026-01-01', '2026-06-30', 'web')
  await hired(paul, 'permanent', '2021-03-01', '2025-11-30', 'brand')
  await db.query(`INSERT INTO circle.member (circle, person, since) VALUES ('brand', $1, '2024-01-01')`, [paul])
  await hired(yusuf, 'fixed-term', '2021-03-01', '2022-02-28', 'web')
  await db.query(`INSERT INTO circle.tenure (circle, holder, role, since) VALUES ('web', $1, 'lead', '2021-03-01')`, [yusuf])
  await db.query(`INSERT INTO circle.member (circle, person, since) VALUES ('web', $1, '2023-01-01')`, [chloe])
})

after(async () => {
  await db.end()
})

test('the circle membership a hire gave counts from the contract\'s first day to its last', async () => {
  assert.equal(await counts(ines, 'web', '2026-01-01'), true)
  assert.equal(await counts(ines, 'web', '2026-06-30'), true)
  assert.equal(await counts(ines, 'web', '2026-07-01'), false, 'a lapsed fixed term ends it with no write')
  assert.equal(await why(ines, 'web', '2026-07-01'), 'its circle membership from a hire counts while the employment runs')
  assert.equal(await why(ines, 'web', '2026-03-01'), null)
})

test('another circle membership of theirs in the circle, a plain one or a lead\'s tenure, still counts', async () => {
  assert.equal(await counts(paul, 'brand', '2026-10-24'), true, 'Paul is a member of Brand by a motion too')
  assert.equal(await counts(yusuf, 'web', '2026-10-24'), true, 'Yusuf leads Web')
  assert.equal(await why(yusuf, 'web', '2026-10-24'), null)
})

test('a circle membership no hire gave, and the root circle, it never bars', async () => {
  assert.equal(await why(chloe, 'web', '2026-10-24'), null)
  assert.equal(await counts(chloe, 'web', '2026-10-24'), true)
  const root = (await one<{ r: string }>('SELECT circle.assembly() AS r')).r
  assert.equal(await why(ines, root, '2026-07-01'), null)
})
