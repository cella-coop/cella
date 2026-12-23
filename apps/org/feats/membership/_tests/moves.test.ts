// The membership lifecycle's trigger (`membership.moves`), on a database
// holding the app's core, core's person and this one: a status moves
// only along the lifecycle, and each move is made once, a second
// admission, suspension or exclusion refused even on the day of the
// first, as the handlers' writes set it; and a suspension that leaves
// the day the last was lifted is refused by its guard. Run by
// `cella test slice membership`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Deps } from '@cella/org-db'
import { write } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { admitting, suspendMember } from '../server/api/index.ts'

const db = new pg.Client()

const refused = async (sql: string, says: RegExp) => {
  await db.query('BEGIN')
  try {
    await assert.rejects(db.query(sql), (e: Error & { code?: string }) => {
      assert.equal(e.code, '09000', e.message)
      assert.match(e.message, says)
      return true
    })
  } finally {
    await db.query('ROLLBACK')
  }
}

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO person.person (address, name) VALUES ('fabien@x', 'Fabien'), ('gaia@x', 'Gaïa'), ('hana@x', 'Hana')`)
  await db.query(
    `INSERT INTO membership.member (address, status, since, invited, suspended, exited, exit) VALUES
       ('fabien@x', 'suspended', '2024-01-10', '2024-01-01', '2026-11-02', NULL, NULL),
       ('gaia@x', 'exited', '2024-01-10', '2024-01-01', NULL, '2026-11-02', 'excluded'),
       ('hana@x', 'active', cella.verdict_date(), '2024-01-01', NULL, NULL, NULL)`,
  )
})

after(async () => {
  await db.end()
})

test('a status moves only along the lifecycle', async () => {
  await refused(`UPDATE membership.member SET status = 'invited' WHERE address = 'gaia@x'`, /invited/)
})

test('a suspension or an exclusion made again is refused, even on its day', async () => {
  await refused(`UPDATE membership.member SET status = 'suspended', suspended = '2026-11-02', exit = NULL WHERE address = 'fabien@x'`, /suspended/)
  await refused(`UPDATE membership.member SET status = 'exited', exited = '2026-11-02', exit = 'excluded' WHERE address = 'gaia@x'`, /exited/)
})

test('a reinstatement of a member active already, or of one who left, is refused', async () => {
  await refused(`UPDATE membership.member SET status = 'active' WHERE address = 'hana@x'`, /active already/)
  await refused(`UPDATE membership.member SET status = 'active' WHERE address = 'gaia@x'`, /cannot become active/)
})

test('an admission made again is refused, even on its day', async () => {
  await db.query('BEGIN')
  try {
    await assert.rejects(admitting(db, { member: 'hana@x', shares: 2, motion: 'm-1' }), (e: Error & { code?: string }) => {
      assert.equal(e.code, '09000', e.message)
      assert.match(e.message, /active/)
      return true
    })
  } finally {
    await db.query('ROLLBACK')
  }
})

// A suspension made by a write, signed by a member who holds the power
// to suspend in the assembly: one that leaves the day the last suspension
// was lifted is refused by `membership.ends`, as `suspended` and
// `reinstated` bound the latest; the handler's clears it and settles.
const scope = 'moves.example'
const camille = 'camille@moves.example'
const iris = 'iris@moves.example'
const as = (actor: string): Deps => ({ db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })

test('a suspension that leaves its member reinstated is refused, and the handler\'s clears it', async () => {
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Camille'), ($2, 'Iris')`, [camille, iris])
  await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'laptop', '2025-01-01')`, [(await fixture(camille, 'laptop')).key, camille])
  await db.query(
    `INSERT INTO membership.member (address, status, since, invited, suspended, reinstated) VALUES
       ($1, 'active', '2024-01-10', '2024-01-01', NULL, NULL),
       ($2, 'active', '2024-01-10', '2024-01-01', '2025-03-01', '2025-04-01')`,
    [camille, iris],
  )
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'ag', true) ON CONFLICT DO NOTHING`)
  const root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('moves-board', $1, 'Board')`, [root])
  await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('moves-board', $1, 'suspend-member', 'm-test/suspend', '2025-01-01')`, [root])
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, 'moves-board')`, [root, camille])
  const request = { member: iris, motion: 'm-moves' }
  const lax = await write(as(camille), {
    op: 'membership:member:suspend',
    request,
    state: async (tx) => {
      await tx.query(`UPDATE membership.member SET status = 'suspended', suspended = cella.verdict_date() WHERE address = $1`, [iris])
      return null
    },
    payload: () => request,
  })
  assert.equal(lax.state, 'refused')
  assert.match((lax as { reason?: string }).reason ?? '', /a suspension clears the day the last was lifted\. Clear the member's reinstatement as you suspend them\./)
  const out = await suspendMember([request], as(camille))
  assert.equal(out.refused.length, 0, out.refused[0]?.reason)
  assert.ok(out.entry !== null, 'the call is an entry')
  assert.deepEqual(
    (await db.query(`SELECT status, to_char(suspended, 'YYYY-MM-DD') AS suspended, reinstated FROM membership.member WHERE address = $1`, [iris])).rows[0],
    { status: 'suspended', suspended: '2026-10-24', reinstated: null },
  )
})
