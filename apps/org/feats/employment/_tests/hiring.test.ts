// Employment's hire, alone, on a database holding only the app's core
// and this feat: a hire writes the worker evolve makes, which its entry
// replays to, column for column; a hire of a worker there and one
// breaking what `employment.worker` holds are refused before anything is
// written; and an append over a worker another write hired since the
// load is refused, the person and the device the hire brought in rolled
// back with it; and a call of several is one entry, signed once, each
// hire alone, as its label declares. Run by `cella test slice employment`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { atomic, single, type Called, type Db, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { replay, type Entry, type Hire, type Hired } from '../shared/models/index.ts'
import { actions } from '../shared/models/commands.ts'
import * as handlers from '../server/handlers/hire.ts'
import { postgres } from '../server/drivers/pg/staff.ts'
import type { Open } from '../server/ports/index.ts'

const db = new pg.Client()
const scope = 'hiring.example'
const camille = 'camille@hiring.example'
const as: Deps = { db, actor: camille, sign: signer(scope, camille, fixture(camille, 'laptop')) }

// A hire called with one item, answering that write's outcome, as the
// form's post does.
const once = <I, T>(command: (items: I[], deps: Deps, open: Open) => Promise<Called<T>>) => (input: I, deps: Deps, open: Open) => single(command, open)(input, deps)
const hire = once(handlers.hire)

const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)
const settledOf = <T>(out: { state: string; reason?: string; value?: T }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}

// A hire of `worker`, on a permanent contract of 35 hours, with a first
// device of its own.
const hireOf = (worker: string, key: string, over: Partial<Hire> = {}): Hire => ({
  worker, name: 'Inès Garnier', job: 'junior developer', contract: 'permanent', start: '2026-11-02', minutes: 2100, key, label: 'laptop', working: 'web',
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
      `SELECT l.n::float8 AS n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD') AS date, i.item AS payload, coalesce(l.form -> '$v', '{}') AS v
       FROM cella.log l CROSS JOIN LATERAL cella.items(l.form) WITH ORDINALITY AS i(item, at)
       WHERE l.settled ORDER BY l.n, i.at`,
    )
  ).rows

// A worker's row, but their circle, their name as whether it holds one,
// and the circle membership the hire made by its seat.
const row = async (address: string) =>
  (
    await db.query(
      `SELECT address, name IS NOT NULL AS name, job, contract, to_char(start, 'YYYY-MM-DD') AS start,
         to_char(until, 'YYYY-MM-DD') AS until, minutes, to_char(hired, 'YYYY-MM-DD') AS hired, membership::float8 AS membership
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
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  // The circle the workers here work in, beside the scope's root.
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web') ON CONFLICT DO NOTHING`)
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
  const seat = hired.members.joined[0].seat
  assert.deepEqual(hired.members, { joined: [{ seat, circle: 'web', member: ines }] })
  const { membership } = await row(olivier)
  assert.deepEqual(await row(olivier), {
    address: olivier, name: true, job: 'apprentice developer', contract: 'apprenticeship', start: '2026-11-02', until: '2028-08-31',
    minutes: 2100, hired: '2026-10-24', membership,
  })
  // Each is a plain member of the circle they work in, from the hire's day.
  const { rows } = await db.query(
    `SELECT m.person, m.circle, m.role, to_char(m.since, 'YYYY-MM-DD') AS since, m.until FROM circle.member m WHERE m.id = ANY($1::bigint[]) ORDER BY m.person`,
    [[seat, membership]],
  )
  assert.deepEqual(rows, [
    { person: ines, circle: 'web', role: null, since: '2026-10-24', until: null },
    { person: olivier, circle: 'web', role: null, since: '2026-10-24', until: null },
  ])
})

test('a hire naming the root circle, or none, as the one its worker works in is refused before anything is written', async () => {
  const { open, seen } = counted()
  const sacha = 'sacha@hiring.example'
  const root = (await db.query<{ r: string }>('SELECT circle.assembly() AS r')).rows[0].r
  assert.ok(root, 'the scope has a root circle')
  for (const working of [root, '']) {
    assert.equal(
      reason(await hire(hireOf(sacha, 'ef'.repeat(32), { working }), as, open)),
      'the worker is hired into no working circle. Name the circle they work in, which is not the root circle.',
    )
  }
  assert.equal(seen.appends, 0)
  assert.equal(await exists('SELECT FROM person.person WHERE address = $1', sacha), false, 'no person was brought in')
})

test('a hire naming a working circle the scope does not hold is refused before anything is written', async () => {
  const { open, seen } = counted()
  const sacha = 'sacha@hiring.example'
  assert.equal(
    reason(await hire(hireOf(sacha, 'ef'.repeat(32), { working: 'wbe' }), as, open)),
    'the scope holds no circle wbe. Name a circle the scope holds as the one they work in.',
  )
  assert.equal(seen.appends, 0)
  assert.equal(await exists('SELECT FROM person.person WHERE address = $1', sacha), false, 'no person was brought in')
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

// A call of several items is one entry, signed once (architecture/record-changes.md,
// "Plural calls"): each hire its handler lets stand applied, and its
// refusals named by place.
const entries = async () => Number((await db.query<{ n: string }>('SELECT count(*) AS n FROM cella.log')).rows[0].n)

test('a hire of several is one entry, applying each hire its handler lets stand and naming each refused by place', async () => {
  const before = await entries()
  const noor = 'noor@hiring.example'
  const yann = 'yann@hiring.example'
  const out = await handlers.hire(
    [hireOf(noor, '34'.repeat(32), { name: 'Noor Haddad' }), hireOf(noor, '56'.repeat(32), { name: 'Noor Haddad' }), hireOf(yann, '78'.repeat(32), { name: 'Yann Le Gall' })],
    as,
    postgres,
  )
  assert.deepEqual(out.applied.map((h) => h.worker), [noor, yann], JSON.stringify(out.refused))
  assert.deepEqual(out.refused, [{ item: 1, reason: 'the address is a worker\'s already: hire someone who is not yet a worker', fix: null }], 'the second hire of one worker sees the first')
  assert.equal(await entries(), before + 1, 'one entry for the call')
  const { rows } = await db.query<{ form: { $call: unknown[] } }>('SELECT form FROM cella.log WHERE n = $1', [out.entry])
  assert.equal(rows[0].form.$call.length, 3, 'the entry holds every item in its place')
  for (const address of [noor, yann]) {
    assert.deepEqual(await replayed(address), await row(address), address)
  }
  assert.equal(await exists('SELECT FROM person.device WHERE key = decode($1, \'hex\')', '56'.repeat(32)), false, 'the refused hire\'s device rolled back with its item')
})

test('a hire declares each item alone, and refuses a caller asking it whole', async () => {
  assert.equal(atomic(actions['employment:worker:hire']), false)
  await assert.rejects(handlers.hire([hireOf('zoe@hiring.example', '9a'.repeat(32))], as, postgres, { atomic: true }), /declares atomic false, not its caller's choice/)
})
