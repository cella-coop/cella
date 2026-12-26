// membership-project's reads of a project's members as their reader, on a
// database holding the app's core, the membership and project feats and
// this graft. A lead and a project member show to a reader of either end,
// the other as Restricted: Desk's project is led by a member of Yard's
// with members one of Desk's and one of Yard's, so its pot, read as a
// reader of Desk alone, shows its lead and its Yard project member as
// Restricted, their address and name never, after the project members they read; as
// a reader of Yard alone shows none, the project being none they
// read; and as a reader of both shows each whole. The lead and the
// project members are tenures of the project lead and project member
// roles held for the project, which a member of the scope reads, so each
// reader is one, seated in the assembly. A member reads their
// own membership whatever they hold, so no reader here is a project member. The
// slice's other tests share the database, so this one keeps to circles,
// people, members and a project of its own. Run by `cella test slice
// membership-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { pot } from '../server/drivers/pg/share.ts'

const db = new pg.Client()
const desk = 'desk-reader@test.example'
const yard = 'yard-reader@test.example'
const both = 'both-reader@test.example'
const ada = 'reads-ada@test.example'
const lena = 'reads-lena@test.example'
const omar = 'reads-omar@test.example'

// What `read` gives `actor` on the app's role, in a transaction rolled
// back.
async function reading<T>(actor: string, read: () => Promise<T>): Promise<T> {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
    return await read()
  } finally {
    await db.query('ROLLBACK')
  }
}

const placed = (actor: string) =>
  reading(actor, async () => {
    const p = (await pot(db, ['reads-desk-site']))[0]
    return { lead: p.lead, placed: p.placed }
  })

before(async () => {
  await db.connect()
  // Desk's project, led by Yard's member, Desk's and Yard's its members,
  // and a reader of each circle and of both.
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('reads-desk', 'Desk'), ('reads-yard', 'Yard')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Desk reader'), ($2, 'Yard reader'), ($3, 'Both reader')`, [desk, yard, both])
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('reads-desk-eye', 'reads-desk', 'Desk eye'), ('reads-yard-eye', 'reads-yard', 'Yard eye')`)
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", scope) VALUES
       ('reads-desk-eye', circle.assembly(), 'read', 'm-2026-321/1', '2026-01-01', 'reads-desk'),
       ('reads-yard-eye', circle.assembly(), 'read', 'm-2026-321/2', '2026-01-01', 'reads-yard')`,
  )
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) VALUES
       ('reads-desk', $1, 'reads-desk-eye'), ('reads-yard', $2, 'reads-yard-eye'),
       ('reads-desk', $3, 'reads-desk-eye'), ('reads-yard', $3, 'reads-yard-eye')`,
    [desk, yard, both],
  )
  for (const [circle, address, name] of [
    ['reads-desk', ada, 'Ada'],
    ['reads-yard', lena, 'Lena'],
    ['reads-yard', omar, 'Omar'],
  ]) {
    await db.query(`INSERT INTO person.person (circle, address, name) VALUES ($1, $2, $3)`, [circle, address, name])
    await db.query(`INSERT INTO membership.member (circle, address, status, since, shares) VALUES ($1, $2, 'active', '2022-01-10', 1)`, [circle, address])
  }
  await db.query(`INSERT INTO project.project (circle, id, title, started) VALUES ('reads-desk', 'reads-desk-site', 'Desk, site', '2026-09-01')`)
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role, held, since) VALUES
       ('reads-desk', $1, 'project-lead', 'projects/reads-desk-site', '2026-09-01'),
       ('reads-desk', $2, 'project-member', 'projects/reads-desk-site', '2026-09-01'),
       ('reads-desk', $3, 'project-member', 'projects/reads-desk-site', '2026-09-01')`,
    [lena, ada, omar],
  )
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('member', circle.assembly(), 'Member') ON CONFLICT DO NOTHING`)
  await db.query(
    `INSERT INTO circle.tenure (circle, holder, role) SELECT circle.assembly(), a, 'member' FROM unnest($1::text[]) a`,
    [[desk, yard, both]],
  )
  // Members the root circle counts, so they read the structure.
  await db.query(
    `INSERT INTO membership.member (circle, address, status, since, shares) SELECT circle.assembly(), a, 'active', '2022-01-10', 1 FROM unnest($1::text[]) a`,
    [[desk, yard, both]],
  )
})

after(async () => {
  await db.end()
})

test('a reader of the project alone reads its Yard lead and project member as Restricted, after the project members they read', async () => {
  assert.deepEqual(await placed(desk), {
    lead: { address: null, name: null },
    placed: [
      { address: ada, name: 'Ada' },
      { address: null, name: null },
    ],
  })
})

test('a reader of the members alone reads no project member of a project they do not read', async () => {
  assert.deepEqual(await placed(yard), { lead: null, placed: [] })
})

test('a reader of both ends reads the project members whole', async () => {
  const whole = {
    lead: { address: lena, name: 'Lena' },
    placed: [
      { address: ada, name: 'Ada' },
      { address: omar, name: 'Omar' },
    ],
  }
  assert.deepEqual(await placed(both), whole)
  const p = (await pot(db, ['reads-desk-site']))[0]
  assert.deepEqual({ lead: p.lead, placed: p.placed }, whole, 'read whole, as no reader at all, the same')
})
