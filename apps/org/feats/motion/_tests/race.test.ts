// Two proposals at once, from two sessions of the slice's database: the
// second's number is read after the first commits, so the year's numbering
// never gives two motions one id. The notary's head lock cannot serialise
// it: `submit` takes that lock after the state, and the state is where the
// number is read, so the numbering takes its own lock. Run by
// `cella test slice motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { proposing } from '@cella/org-motion/api'

const a = new pg.Client()
const b = new pg.Client()
const watch = new pg.Client()
const camille = 'camille@lanterne.example'
const year = '2032'

const forget = () =>
  Promise.all(
    ['motion.roll', 'motion.action'].map((t) => watch.query(`DELETE FROM ${t} WHERE motion LIKE $1`, [`m-${year}-%`])),
  ).then(() => watch.query('DELETE FROM motion.motion WHERE id LIKE $1', [`m-${year}-%`]))

before(async () => {
  for (const c of [a, b, watch]) {
    await c.connect()
  }
  for (const c of [a, b]) {
    await c.query(`SET cella.clock = '${year}-03-02'`)
    await c.query(`SELECT set_config('cella.actor', $1, false)`, [camille])
  }
  await watch.query(`INSERT INTO circle.circle (id, name) SELECT 'ag', 'ag' WHERE NOT EXISTS (SELECT FROM circle.grantee g WHERE g.id = 'ag')`)
  await forget()
})

after(async () => {
  // A failure path can leave a or b mid-transaction, still holding locks
  // on the m-2032-% rows; rolling both back before forget()'s DELETEs run
  // keeps a failed test reported rather than hanging the suite.
  await Promise.all([a, b].map((c) => c.query('ROLLBACK').catch(() => {})))
  await forget()
  for (const c of [a, b, watch]) {
    await c.end()
  }
})

const propose = (db: pg.Client, title: string) =>
  proposing({ circle: 'ag', title, deadline: `${year}-03-16`, body: title, actions: [] }).state(db, {} as never)
const pid = async (db: pg.Client) => (await db.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0].pid
const number = (id: string) => Number(id.split('-')[2])

test('the second of two proposals at once waits on the first, and takes the year\'s next number after it', async () => {
  const [pa, pb] = [await pid(a), await pid(b)]
  await a.query('BEGIN')
  await b.query('BEGIN')
  const first = await propose(a, 'the first')
  const waiting = propose(b, 'the second')
  // A fast failure, as a unique violation would be, names itself rather than timing out the wait below.
  let failed: unknown
  waiting.catch((e) => { failed = e })
  for (let i = 0; ; i++) {
    const { rows } = await watch.query<{ on: number[] }>('SELECT pg_blocking_pids($1) AS on', [pb])
    if (failed) throw failed
    if (rows[0].on.includes(pa)) break
    assert.ok(i < 500, 'the second proposal waits on the first')
    await new Promise((r) => setTimeout(r, 10))
  }
  await a.query('COMMIT')
  const second = await waiting
  await b.query('COMMIT')
  assert.equal(number(second.motion), number(first.motion) + 1)
})
