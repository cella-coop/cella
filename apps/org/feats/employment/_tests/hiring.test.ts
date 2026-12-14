// Employment's hire, alone, on a database holding only the app's core
// and this feat: a hire writes the worker evolve makes, which its entry
// replays to, column for column; a hire of a worker there and one
// breaking what `employment.worker` holds are refused before anything is
// written; and an append over a worker another write hired since the
// load is refused, the person and the device the hire brought in rolled
// back with it. Run by `cella test slice employment`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Db, Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { replay, type Entry, type Hire, type Hired } from '../shared/models/index.ts'
import { hire } from '../server/handlers/hire.ts'
import { postgres } from '../server/drivers/pg/staff.ts'
import type { Open } from '../server/ports/index.ts'

const db = new pg.Client()
const scope = 'hiring.example'
const camille = 'camille@hiring.example'
const as: Deps = { db, actor: camille, sign: signer(scope, camille, fixture(camille, 'laptop')) }

const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)
const settledOf = <T>(out: { state: string; reason?: string; value?: T }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}

// A hire of `worker`, on a permanent contract of 35 hours, with a first
// device of its own.
const hireOf = (worker: string, key: string, over: Partial<Hire> = {}): Hire => ({
  worker, name: 'Inès Garnier', job: 'junior developer', contract: 'permanent', start: '2026-11-02', minutes: 2100, key, label: 'laptop',
  ...over,
})

// The pg driver, each append it makes counted, and `after` run after each
// load, as another write landing between the two.
const counted = (after?: (tx: Db) => Promise<unknown>) => {
  const seen = { appends: 0 }
  const open: Open = (tx) => {
    const port = postgres(tx)
    return {
      ...port,
      load: async (address) => {
        const loaded = await port.load(address)
        await after?.(tx)
        return loaded
      },
      append: async (...args) => {
        seen.appends++
        return port.append(...args)
      },
    }
  }
  return { open, seen }
}

// The log's settled entries, in order, as a fold reads them.
const logged = async (): Promise<Entry[]> =>
  (
    await db.query<Entry>(
      `SELECT l.n::float8 AS n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD') AS date, i.item AS payload
       FROM cella.log l CROSS JOIN LATERAL cella.items(l.form) WITH ORDINALITY AS i(item, at)
       WHERE l.settled ORDER BY l.n, i.at`,
    )
  ).rows

// A worker's row, but their circle, their name as whether it holds one.
const row = async (address: string) =>
  (
    await db.query(
      `SELECT address, name IS NOT NULL AS name, job, contract, to_char(start, 'YYYY-MM-DD') AS start,
         to_char(until, 'YYYY-MM-DD') AS until, minutes, to_char(hired, 'YYYY-MM-DD') AS hired
       FROM employment.worker WHERE address = $1`,
      [address],
    )
  ).rows[0]

// The worker as the log's entries replay them, their name as whether the
// log committed to one.
const replayed = async (address: string) => {
  const s = replay(await logged()).get(address)
  assert.ok(s, `the log replays ${address}`)
  return { ...s, name: s.name?.commitment != null }
}

const exists = async (sql: string, address: string) => Boolean((await db.query(sql, [address])).rowCount)

before(async () => {
  await db.connect()
  // Every actor holds every power, and every feature is enabled
  // everywhere, in place of core's guards, which read seats, mandates and
  // a layout this test does not make; any device signs for anyone.
  await db.query(`DELETE FROM cella.guard WHERE fn IN ('circle_person.empowered(jsonb)'::regprocedure, 'circle.enabling(jsonb)'::regprocedure)`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea)', 'test')`)
})

after(async () => {
  await db.end()
})

test('a hire writes the worker evolve makes, which the log replays to', async () => {
  const { open, seen } = counted()
  const ines = 'ines@hiring.example'
  const hired = settledOf<Hired>(await hire(hireOf(ines, 'ab'.repeat(32)), as, open))
  assert.equal(hired.hired, '2026-10-24')
  const olivier = 'olivier@hiring.example'
  settledOf(await hire(
    hireOf(olivier, 'cd'.repeat(32), { name: 'Olivier Roux', job: 'apprentice developer', contract: 'apprenticeship', until: '2028-08-31' }),
    as,
    open,
  ))
  assert.equal(seen.appends, 2)
  for (const address of [ines, olivier]) {
    assert.deepEqual(await replayed(address), await row(address), address)
  }
  assert.deepEqual(await row(olivier), {
    address: olivier, name: true, job: 'apprentice developer', contract: 'apprenticeship', start: '2026-11-02', until: '2028-08-31',
    minutes: 2100, hired: '2026-10-24',
  })
})

test('a hire of a worker there, and one breaking what employment.worker holds, are refused before anything is written', async () => {
  const { open, seen } = counted()
  const sacha = 'sacha@hiring.example'
  assert.equal(reason(await hire(hireOf('ines@hiring.example', 'ef'.repeat(32)), as, open)), 'the address is a worker\'s already: hire someone who is not yet a worker')
  assert.equal(reason(await hire(hireOf(sacha, 'ef'.repeat(32), { job: '' }), as, open)), 'the worker is hired to no job: name the job they are hired to')
  assert.equal(
    reason(await hire(hireOf(sacha, 'ef'.repeat(32), { contract: 'fixed-term' }), as, open)),
    'the contract, fixed-term, names no last day: name the day it ends',
  )
  assert.equal(
    reason(await hire(hireOf(sacha, 'ef'.repeat(32), { contract: 'fixed-term', until: '2026-11-01' }), as, open)),
    `the contract ends on 2026-11-01, before it starts on 2026-11-02: end it on its first day or later`,
  )
  assert.equal(
    reason(await hire(hireOf(sacha, 'ef'.repeat(32), { minutes: 49 * 60 }), as, open)),
    `the worker is hired for 2940 minutes a week: hire them for more than none and at most 48 hours`,
  )
  assert.equal(seen.appends, 0)
  assert.equal(await exists('SELECT FROM person.person WHERE address = $1', sacha), false, 'no person was brought in')
})

test('an append over a worker another write hired since the load is refused, and rolls the hire back', async () => {
  const lea = 'lea@hiring.example'
  const { open } = counted((tx) =>
    tx.query(
      `INSERT INTO employment.worker (address, name, job, contract, start, minutes, hired)
       VALUES ($1, 'Léa Moreau', 'designer', 'permanent', '2026-11-02', 2100, '2026-10-24')`,
      [lea],
    ))
  assert.equal(reason(await hire(hireOf(lea, '12'.repeat(32), { name: 'Léa Moreau' }), as, open)), 'the worker was hired by another write since it was read: their hire stands')
  assert.equal(await exists('SELECT FROM employment.worker WHERE address = $1', lea), false, 'the refusal rolled the other write back with it')
  assert.equal(await exists('SELECT FROM person.person WHERE address = $1', lea), false, 'the person the hire brought in rolled back')
  assert.equal(await exists('SELECT FROM person.device WHERE address = $1', lea), false, 'no device was enrolled')
})
