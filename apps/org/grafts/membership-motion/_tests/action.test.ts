// What a motion asks of members, on a database holding the app's core,
// the motion and member feats and this graft: the kinds it registers,
// `membership_motion.asks` checking each action applies to its member,
// `circle_asks` seating a person who is no member outside the assembly
// alone, and
// the guards on a suspension, a reinstatement and an exclusion naming
// what the cited motion asks. Run by `cella test slice membership-motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()

const guard = async (fn: string, payload: object) => (await db.query<{ r: string | null }>(`SELECT membership_motion.${fn}($1) AS r`, [payload])).rows[0].r

// What `actor`, who holds no mandate here, reads of `sql` as the app,
// through the row-level policies the feats' queries read under.
const readsAs = async (actor: string, sql: string) => {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    return (await db.query(sql)).rows
  } finally {
    await db.query('ROLLBACK')
  }
}

before(async () => {
  await db.connect()
  await db.query(
    `WITH person AS (INSERT INTO person.person (address, name) VALUES ('ines@lanterne.example', 'Inès Haddad'),
       ('chloe@lanterne.example', 'Chloé Moreau'),
       ('old@lanterne.example', 'Old') ON CONFLICT DO NOTHING) INSERT INTO membership.member (address, status, shares) VALUES
       ('ines@lanterne.example', 'invited', 0),
       ('chloe@lanterne.example', 'active', 20),
       ('old@lanterne.example', 'exited', 0)`,
  )
  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES
       ('m-1', 'ag', 'camille@lanterne.example', 'Admit Inès', 'consent', 'consent', '2026-10-14', '2026-10-31'),
       ('m-2', 'ag', 'camille@lanterne.example', 'Admit Chloé again', 'consent', 'consent', '2026-10-14', '2026-10-31'),
       ('m-3', 'ag', 'camille@lanterne.example', 'Suspend Chloé', 'consent', 'consent', '2026-10-14', '2026-10-31'),
       ('m-4', 'ag', 'camille@lanterne.example', 'Let the old go again', 'consent', 'consent', '2026-10-14', '2026-10-31'),
       ('m-5', 'ag', 'camille@lanterne.example', 'Reinstate Chloé', 'consent', 'consent', '2026-10-14', '2026-10-31')`,
  )
  await db.query(
    `INSERT INTO motion.action (motion, n, kind, args) VALUES
       ('m-1', 1, 'admit', '{"member": "ines@lanterne.example", "shares": 20}'),
       ('m-2', 1, 'admit', '{"member": "chloe@lanterne.example", "shares": 5}'),
       ('m-3', 1, 'suspend', '{"member": "chloe@lanterne.example"}'),
       ('m-4', 1, 'exclude', '{"member": "old@lanterne.example"}'),
       ('m-5', 1, 'reinstate', '{"member": "chloe@lanterne.example"}')`,
  )
  // Brand and coordination, circles beside the assembly: coordination
  // may decide who sits in Brand, and Brand may not decide it itself.
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('brand', 'Brand'), ('coordination', 'Coordination') ON CONFLICT DO NOTHING`)
  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES
       ('m-6', 'coordination', 'camille@lanterne.example', 'Seat Inès in Brand', 'consent', 'consent', '2026-10-14', '2026-10-31'),
       ('m-7', 'ag', 'camille@lanterne.example', 'Seat Inès in the assembly', 'consent', 'consent', '2026-10-14', '2026-10-31')`,
  )
  await db.query(
    `INSERT INTO motion.action (motion, n, kind, args) VALUES
       ('m-6', 1, 'seat', '{"circle": "brand", "member": "ines@lanterne.example"}'),
       ('m-7', 1, 'seat', '{"circle": "ag", "member": "ines@lanterne.example"}')`,
  )
})

after(async () => {
  await db.end()
})

test('the graft registers admitting, suspending, reinstating and excluding a member, seating one or a role, creating and amending a circle, arranging the coop\'s features, showing a group, hiding a menu item and enabling a feature in a circle, and making and amending a role, and granting and ending support', async () => {
  const { rows } = await db.query(`SELECT kind FROM motion.carries WHERE owner = 'membership-motion' ORDER BY kind`)
  assert.deepEqual(rows.map((r) => r.kind), ['admit', 'amend-circle', 'amend-role', 'arrange-features', 'circle', 'enable-feature', 'end-support', 'exclude', 'hide-item', 'install-feat', 'reinstate', 'retire-feat', 'role', 'seat', 'seat-role', 'show-group', 'support', 'suspend', 'unseat', 'unseat-role'])
})

test('a proposal asks of each member what can become of them', async () => {
  assert.equal(await guard('asks', { motion: 'm-1' }), null)
  assert.equal(await guard('asks', { motion: 'm-3' }), null)
  assert.equal(await guard('asks', { motion: 'm-2' }), 'the member is active, not invited')
  assert.equal(await guard('asks', { motion: 'm-4' }), 'the member is exited, not active or suspended')
  assert.equal(await guard('asks', { motion: 'm-5' }), 'the member is active, not suspended')
})

test('a seat outside the assembly asks no membership: Inès, invited and no member, is seated in Brand by coordination, and refused in the assembly by her membership', async () => {
  assert.equal(await guard('circle_asks', { motion: 'm-6' }), null)
  assert.equal(
    await guard('circle_asks', { motion: 'm-7' }),
    "the member may not sit in ag: its seats are its active members', their membership being invited",
  )
})

test('a suspension, a reinstatement or an exclusion cites a motion that asks it of that member', async () => {
  assert.match((await guard('admits', { motion: 'm-1', member: 'ines@lanterne.example', shares: 40 })) ?? '', /m-1 does not admit the member with 40 shares/)
  assert.equal(await guard('admits', { motion: 'm-1', member: 'ines@lanterne.example', shares: 20 }), null)
  // No motion is the motion feat's to refuse (`motion.carried`), so this
  // guard says nothing of it.
  assert.equal(await guard('ends', { motion: 'nowhere', member: 'chloe@lanterne.example' }), null)
})

test('an admission a close carries seats the member it admits', async () => {
  // Before its motion closed and passed, an admission is the motion feat's
  // to refuse (`motion.carried`), and this guard says nothing of it.
  assert.equal(await guard('closes', { motion: 'm-1', member: 'ines@lanterne.example', shares: 20 }), null)
  // Closed with Chloé's consent, the one stance its roll counted, it passes.
  await db.query(`INSERT INTO motion.vote (receipt, motion, member, stance, at) VALUES (9001, 'm-1', 'chloe@lanterne.example', 'consent', '2026-10-20')`)
  await db.query(`UPDATE motion.motion SET closed = '2026-10-31', cutoff = 9002 WHERE id = 'm-1'`)
  await db.query(`INSERT INTO motion.counted (motion, member) VALUES ('m-1', 'chloe@lanterne.example')`)
  assert.equal((await db.query<{ p: boolean }>(`SELECT motion.passes('m-1') AS p`)).rows[0].p, true)
  assert.equal(
    await guard('closes', { motion: 'm-1', member: 'ines@lanterne.example', shares: 20 }),
    "motion m-1 admits a member this write seats nowhere: an admission makes its member a member of the root circle. Seat the member the admission admits.",
  )
  assert.equal(await guard('closes', { motion: 'm-1', member: 'ines@lanterne.example', shares: 20, seat: 0 }), "motion m-1 admits a member this write seats nowhere: an admission makes its member a member of the root circle. Seat the member the admission admits.")
})

test('the actions read motion through its query as their reader: one who reads none of the assembly\'s motions reads none of their actions', async () => {
  const sql = `SELECT motion, kind, member FROM membership_motion.action WHERE motion = 'm-1'`
  assert.deepEqual((await db.query(sql)).rows, [{ motion: 'm-1', kind: 'admit', member: 'ines@lanterne.example' }])
  assert.deepEqual(await readsAs('nobody@lanterne.example', sql), [])
})
