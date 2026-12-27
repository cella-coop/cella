// Membership's handlers load, decide, evolve and append (architecture/code.md,
// "Handlers"), on a database holding the app's core, core's person and
// this one: what an admission, a credit and a suspension write is what
// membership's evolve leaves; a move the lifecycle does not make from
// the status loaded, and a member not there, are refused before the
// append, in the trigger's and the guards' words; and an append over a
// membership another write moved since its load is refused, so neither
// a move nor a credit of shares is lost. Each command takes a list: a call
// suspending two, one suspended already, suspends the other as one
// entry. Run by `cella test slice membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Called, Db, Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { admitting } from '../server/handlers/admit.ts'
import { crediting } from '../server/handlers/credit.ts'
import { happened } from '../server/handlers/member.ts'
import { suspend } from '../server/handlers/lifecycle.ts'
import { postgres } from '../server/drivers/pg/members.ts'
import type { Open } from '../server/ports/index.ts'
import { evolve } from '../shared/models/evolve.ts'

const db = new pg.Client()

const scope = 'handlers.example'
const camille = 'camille@handlers.example'
const fabien = 'fabien@handlers.example'
const hana = 'hana@handlers.example'
const iris = 'iris@handlers.example'
const nora = 'nora@handlers.example'
const gil = 'gil@handlers.example'
const as = (actor: string): Deps => ({ db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })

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

// A call of one's refusal.
const reason = (out: Called<unknown>) => {
  assert.equal(out.entry, null, 'the call is no entry')
  return out.refused[0]?.reason
}

// Runs `body` in a transaction rolled back after it, as a graft's write
// runs `admitting` and `crediting` inside its own.
const inside = async (body: () => Promise<void>) => {
  await db.query('BEGIN')
  try {
    await body()
  } finally {
    await db.query('ROLLBACK')
  }
}

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Camille'), ($2, 'Fabien'), ($3, 'Hana'), ($4, 'Iris'), ($5, 'Nora'), ($6, 'Gil')`, [
    camille,
    fabien,
    hana,
    iris,
    nora,
    gil,
  ])
  // Camille signs, and Nora holds a device, as admitting someone invited asks.
  for (const who of [camille, nora]) {
    await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'laptop', '2025-01-01')`, [(await fixture(who, 'laptop')).key, who])
  }
  await db.query(
    `INSERT INTO membership.member (address, status, since, shares, invited, suspended) VALUES
       ($1, 'active', '2024-01-10', 10, '2024-01-01', NULL),
       ($2, 'suspended', '2024-01-10', 10, '2024-01-01', '2026-11-02'),
       ($3, 'active', '2024-01-10', 10, '2024-01-01', NULL),
       ($4, 'active', '2024-01-10', 10, '2024-01-01', NULL),
       ($5, 'invited', NULL, 0, '2026-10-01', NULL),
       ($6, 'active', '2024-01-10', 10, '2024-01-01', NULL)`,
    [camille, fabien, hana, iris, nora, gil],
  )
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'ag', true) ON CONFLICT DO NOTHING`)
  const root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('handlers-board', $1, 'Board')`, [root])
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('handlers-board', $1, 'suspend-member', 'm-test/suspend', '2025-01-01')`,
    [root],
  )
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, 'handlers-board')`, [root, camille])
})

after(async () => {
  await db.end()
})

test('an admission, a credit and a suspension write what membership\'s evolve leaves, the admission making the member a member of the root circle', async () => {
  await inside(async () => {
    const loaded = await postgres(db).load(nora)
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [camille])
    const by = await postgres(db).by()
    const admitted = await admitting(db, { member: nora, shares: 3, motion: 'm-handlers' }, postgres)
    assert.equal(admitted.since, '2026-10-24')
    assert.equal(admitted.circle, 'ag')
    assert.deepEqual((await db.query('SELECT circle, person, role, since::text FROM circle.member WHERE id = $1', [admitted.seat])).rows, [{ circle: 'ag', person: nora, role: null, since: '2026-10-24' }])
    const want = evolve(loaded, happened('membership:member:admit', { member: nora, shares: 3 }, by))
    assert.deepEqual(await postgres(db).load(nora), want)
    assert.equal(await crediting(db, nora, 2, postgres), 5)
    assert.deepEqual(await postgres(db).load(nora), { ...want, shares: 5 })
  })
  const before = await postgres(db).load(iris)
  const by = await postgres(db).by()
  const out = await suspend([{ member: iris, motion: 'm-handlers' }], as(camille), postgres)
  assert.equal(out.refused.length, 0, out.refused[0]?.reason)
  assert.ok(out.entry !== null, 'the call is an entry')
  assert.deepEqual(await postgres(db).load(iris), evolve(before, happened('membership:member:suspend', { member: iris }, { ...by, actor: camille })))
})

test('a move its lifecycle does not make, and a member not there, are refused before the append', async () => {
  const { open, seen } = counted()
  await inside(async () => {
    await assert.rejects(admitting(db, { member: hana, shares: 2, motion: 'm-handlers' }, open), /^Error: the member is active already, since 2024-01-10$/)
  })
  await inside(async () => {
    await assert.rejects(admitting(db, { member: 'no-one@handlers.example', shares: 2, motion: 'm-handlers' }, open), /^Error: no such member\. Name a member the coop holds\.$/)
  })
  assert.equal(reason(await suspend([{ member: fabien, motion: 'm-handlers' }], as(camille), open)), 'the member is suspended already, since 2026-11-02')
  assert.equal(reason(await suspend([{ member: 'no-one@handlers.example', motion: 'm-handlers' }], as(camille), open)), 'no such member')
  assert.equal(seen.appends, 0, 'no refused write reached the append')
})

test('an append over a membership another write moved since its load is refused, and a credit of shares is never lost', async () => {
  const { open } = counted(() => db.query(`UPDATE membership.member SET status = 'exited', exited = '2026-10-24', exit = 'excluded' WHERE address = $1`, [gil]))
  assert.equal(reason(await suspend([{ member: gil, motion: 'm-handlers' }], as(camille), open)), 'the membership moved on since it was read')
  assert.equal((await postgres(db).load(gil))?.status, 'exited', 'the other write stands')
  await inside(async () => {
    const credited = counted((tx) => tx.query('UPDATE membership.member SET shares = shares + 4 WHERE address = $1', [camille]))
    await assert.rejects(crediting(db, camille, 2, credited.open), /the membership moved on since it was read/)
    assert.equal((await postgres(db).load(camille))?.shares, 14, 'the credit made between stands')
  })
})

test('a call suspending two, one suspended already, suspends the other as one entry', async () => {
  const before = await postgres(db).load(hana)
  const by = await postgres(db).by()
  const out = await suspend([{ member: fabien, motion: 'm-handlers' }, { member: hana, motion: 'm-handlers' }], as(camille), postgres)
  assert.deepEqual(out.applied, [{ member: hana, on: '2026-10-24' }])
  assert.deepEqual(out.refused, [{ item: 0, reason: 'the member is suspended already, since 2026-11-02', fix: null }])
  assert.ok(out.entry !== null, 'the call is one entry')
  assert.deepEqual(await postgres(db).load(hana), evolve(before, happened('membership:member:suspend', { member: hana }, { ...by, actor: camille })))
})
