// Circle's handlers, alone, on a database holding only the app's core and
// this feat: a circle's creation, amendment and icon, its saved views, a
// role's making and amending and a seat's adding and removal, a person's
// and a role's, each load what the command names, evolve it, judge it
// and append it, which the log replays to by circle's evolve; and an
// append over a circle, a role or a seat another write changed since its
// load is refused. Run by `cella test slice circle`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Called, type Db, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { replay, type Entry } from '../shared/models/index.ts'
import * as circles from '../server/handlers/circle.ts'
import * as roles from '../server/handlers/role.ts'
import * as seats from '../server/handlers/seat.ts'
import { postgres } from '../server/drivers/pg/circles.ts'
import type { Open } from '../server/ports/index.ts'

const db = new pg.Client()
const scope = 'handlers.example'
const camille = 'camille@handlers.example'
const dana = 'dana@handlers.example'
const as: Deps = { db, actor: camille, sign: signer(scope, camille, fixture(camille, 'laptop')) }

const once = <I, T>(command: (items: I[], deps: Deps, open: Open) => Promise<Called<T>>) => (input: I, open: Open = postgres) => single(command, open)(input, as)
const makeRole = once(roles.makeRole)
const amendRole = once(roles.amendRole)
const addSeat = once(seats.addSeat)
const removeSeat = once(seats.removeSeat)
const seatRole = once(seats.seatRole)
const unseatRole = once(seats.unseatRole)
const create = once(circles.create)
const amend = once(circles.amend)
const icon = once(circles.icon)
const saveView = once(circles.saveView)

const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)
const settledOf = <T>(out: { state: string; reason?: string; value?: T }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}

// The port, its loads followed by another write in the same transaction,
// as if it had settled between the load and the append.
const meddled = (after: (tx: Db) => Promise<unknown>): Open => (tx) => {
  const port = postgres(tx)
  return {
    ...port,
    circle: async (id, lock) => {
      const loaded = await port.circle(id, lock)
      await after(tx)
      return loaded
    },
    role: async (id) => {
      const loaded = await port.role(id)
      await after(tx)
      return loaded
    },
    seats: async (named, fresh) => {
      const loaded = await port.seats(named, fresh)
      await after(tx)
      return loaded
    },
  }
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

const table = async (sql: string) => (await db.query(sql)).rows

before(async () => {
  await db.connect()
  // Every actor holds every power, and every feature is enabled
  // everywhere, in place of core's guards, which read seats, mandates and
  // a layout this test does not make; any device signs for anyone.
  for (const fn of ['circle_person.empowered(jsonb)', 'circle.enabling(jsonb)']) {
    await db.query(`DELETE FROM cella.guard WHERE fn = to_regprocedure($1)`, [fn])
  }
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'ag', true) ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('kitchen', 'Kitchen'), ('hall', 'Hall') ON CONFLICT DO NOTHING`)
})

after(async () => {
  await db.end()
})

test('a role made and amended and seats added and ended write what evolve leaves, which the log replays to', async () => {
  settledOf(await makeRole({ id: 'cook', circle: 'kitchen', name: 'Cook', duty: 'Cooks', holders: 2, motion: 'm-1' }))
  assert.deepEqual(settledOf(await amendRole({ role: 'cook', holders: null, duty: 'Cooks lunch', motion: 'm-2' })), {
    role: 'cook',
    was: { duty: 'Cooks', holders: 2 },
  })
  const tenure = settledOf(await addSeat({ circle: 'kitchen', member: dana, role: 'cook', motion: 'm-3' }))
  assert.equal(tenure.since, '2026-10-24')
  const member = settledOf(await addSeat({ circle: 'kitchen', member: dana, role: null, motion: 'm-4' }))
  const joined = settledOf(await seatRole({ circle: 'hall', role: 'cook', motion: 'm-5' }))
  // A seat ends after the day it began.
  await db.query(`SET cella.clock = '2026-10-25'`)
  assert.deepEqual(settledOf(await removeSeat({ circle: 'kitchen', member: dana, role: null, motion: 'm-6' })), { seat: member.seat, until: '2026-10-25' })
  assert.deepEqual(settledOf(await unseatRole({ circle: 'hall', role: 'cook', motion: 'm-7' })), { seat: joined.seat, until: '2026-10-25' })
  assert.deepEqual(settledOf(await unseatRole({ circle: 'hall', role: 'cook', motion: 'm-8' })), { seat: 0, until: '' }, 'none runs, so none ends')

  const s = replay(await logged())
  assert.deepEqual(
    await table(`SELECT id, circle, name, duty, holders FROM circle.role WHERE id = 'cook'`),
    [s.roles.get('cook')],
  )
  const seated = (sql: string) => table(`${sql} AND circle IN ('kitchen', 'hall') ORDER BY id`)
  assert.deepEqual(
    await seated(`SELECT id::float8 AS id, circle, person, role, to_char(since, 'YYYY-MM-DD') AS since, to_char(until, 'YYYY-MM-DD') AS until FROM circle.member WHERE true`),
    [...s.members.values()].sort((a, b) => a.id - b.id),
  )
  assert.deepEqual(
    await seated(`SELECT id::float8 AS id, holder, role, circle, held, to_char(since, 'YYYY-MM-DD') AS since, to_char(until, 'YYYY-MM-DD') AS until FROM circle.tenure WHERE true`),
    [s.tenures.get(tenure.seat)],
  )
})

test('an amendment of no role is refused at its load, and of one another write changed since, at its append', async () => {
  assert.equal(reason(await amendRole({ role: 'nowhere', name: 'None', motion: 'm-9' })), 'no role nowhere. Amend a role there is.')
  const open = meddled((tx) => tx.query(`UPDATE circle.role SET name = 'Chef' WHERE id = 'cook'`))
  assert.match(reason(await amendRole({ role: 'cook', holders: 1, motion: 'm-10' }, open)), /^the cook role moved on since it was read/)
  assert.deepEqual(await table(`SELECT name, holders FROM circle.role WHERE id = 'cook'`), [{ name: 'Chef', holders: null }], 'the other write stands, and the refused one wrote nothing')
})

test('the end of a seat another write ended since its load is refused', async () => {
  const { seat } = settledOf(await addSeat({ circle: 'hall', member: dana, role: null, motion: 'm-11' }))
  await db.query(`SET cella.clock = '2026-10-26'`)
  const open = meddled((tx) => tx.query(`UPDATE circle.member SET until = '2026-10-27' WHERE id = $1`, [seat]))
  assert.match(reason(await removeSeat({ circle: 'hall', member: dana, role: null, motion: 'm-12' }, open)), new RegExp(`^seat ${seat} moved on since it was read`))
  assert.deepEqual(await table(`SELECT until FROM circle.member WHERE id = ${seat}`), [{ until: null }])
})

test('a circle created, amended, given an icon and a view writes what evolve leaves, which the log replays to', async () => {
  settledOf(await create({ id: 'garden', name: 'Garden', purpose: 'Grows the greens', motion: 'm-13' }))
  assert.deepEqual(settledOf(await amend({ circle: 'garden', name: 'Gardens', procedure: 'majority', motion: 'm-14' })), {
    circle: 'garden',
    was: { name: 'Garden', procedure: 'consent' },
  })
  settledOf(await icon({ circle: 'garden', icon: 'leaf' }))
  const { view } = settledOf(await saveView({ circle: 'garden', collection: 'tasks', name: 'Due', spec: { sort: 'due' }, published: true }))
  assert.equal(reason(await icon({ circle: 'nowhere', icon: 'leaf' })), 'no circle nowhere')

  const s = replay(await logged())
  assert.deepEqual(
    await table(`SELECT id, name, assembly, purpose, procedure, icon FROM circle.circle WHERE id = 'garden'`),
    [s.circles.get('garden')],
  )
  assert.deepEqual(
    await table(`SELECT id, circle, collection, name, spec, published FROM circle.view WHERE circle = 'garden'`),
    [s.views.get(view)],
  )
})

test('an amendment of no circle is refused at its load, and of one another write changed since, at its append', async () => {
  assert.equal(reason(await amend({ circle: 'nowhere', name: 'None', motion: 'm-15' })), 'no circle nowhere. Amend a circle there is.')
  const open = meddled((tx) => tx.query(`UPDATE circle.circle SET purpose = 'Grows herbs' WHERE id = 'garden'`))
  assert.match(reason(await amend({ circle: 'garden', name: 'Herb garden', motion: 'm-16' }, open)), /^the garden circle moved on since it was read/)
  assert.deepEqual(await table(`SELECT name, purpose FROM circle.circle WHERE id = 'garden'`), [{ name: 'Gardens', purpose: 'Grows the greens' }])
})
