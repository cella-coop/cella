// A mandate's page as its driver reads it, alone, on a database holding
// only the app's core and this feat: a mandate three deep reads its
// chain from the root the assembly issued, which has no parent, down to
// itself; the root reads what was issued under it, by depth; each where
// it stands on the verdict date; an id no mandate has reads none; and a
// reader who holds a role and is no member reads no mandate, not even the
// one on their role, since the structure is the members', where a member
// reads its chain from the root. A collective mandate holds only over the
// circles its scope covers (`circle.holds`): one on Web over Web alone,
// one on `own` over its own circle, one unscoped over every circle.
// Run by `cella test slice circle`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { mandate } from '../server/api/index.ts'

const db = new pg.Client()

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
})

after(async () => {
  await db.end()
})

test('a mandate three deep reads its chain from the assembly\'s root down to itself, and the root what was issued under it', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'Assembly', true) ON CONFLICT DO NOTHING`)
    for (const [id, name] of [['coordination', 'Coordination'], ['operations', 'Operations'], ['brand', 'Brand']]) {
      await db.query('INSERT INTO circle.circle (id, name) VALUES ($1, $2) ON CONFLICT DO NOTHING', [id, name])
    }
    await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('lineage-buyer', 'brand', 'Print buyer')`)
    const grant = async (grantee: string, issuer: string, parent: string | null, policy: string, limit: string, scope: string | null, revoked: string | null = null) =>
      (await db.query<{ id: string }>(
        `INSERT INTO circle.mandate (grantee, issuer, parent, power, policy, "from", "limit", scope, revoked)
         VALUES ($1, $2, $3, 'approve-bill', $4, '2026-01-01', $5, $6, $7) RETURNING id::text`,
        [grantee, issuer, parent, policy, limit, scope, revoked],
      )).rows[0].id
    const root = await grant('coordination', 'ag', null, 'm-2099-901/1', '300000', null)
    const mid = await grant('operations', 'coordination', root, 'm-2099-902/1', '200000', null)
    const deep = await grant('lineage-buyer', 'operations', mid, 'm-2099-903/1', '120000', 'brand')
    const gone = await grant('brand', 'operations', mid, 'm-2099-904/1', '50000', 'brand', '2026-10-01')

    const read = await mandate(db, deep)
    assert.ok(read)
    assert.deepEqual(
      read.chain.map((k) => [k.id, k.depth, k.grantee, k.issuer, k.parent, k.limit, k.scope]),
      [
        [root, 0, 'coordination', 'ag', null, 300000, null],
        [mid, 1, 'operations', 'coordination', root, 200000, null],
        [deep, 2, 'lineage-buyer', 'operations', mid, 120000, 'brand'],
      ],
    )
    assert.deepEqual([read.granteeName, read.circle, read.state, read.since], ['Print buyer', 'brand', 'stands', '2026-01-01'])
    assert.deepEqual(read.under, [])

    const top = await mandate(db, root)
    assert.ok(top)
    assert.deepEqual(top.chain.map((k) => k.id), [root])
    assert.deepEqual(
      top.under.map((k) => [k.id, k.depth, k.state, k.since]),
      [[mid, 1, 'stands', '2026-01-01'], [deep, 2, 'stands', '2026-01-01'], [gone, 2, 'revoked', '2026-10-01']],
    )
    assert.equal(await mandate(db, '999999'), null)
    assert.equal(await mandate(db, 'not-a-mandate'), null)
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a reader who holds a role and is no member reads no mandate, not even the one on their role, and a member reads its chain from the root', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'Assembly', true) ON CONFLICT DO NOTHING`)
    for (const [id, name] of [['coordination', 'Coordination'], ['operations', 'Operations'], ['brand', 'Brand']]) {
      await db.query('INSERT INTO circle.circle (id, name) VALUES ($1, $2) ON CONFLICT DO NOTHING', [id, name])
    }
    await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('withheld-buyer', 'brand', 'Print buyer'), ('member', 'ag', 'Member') ON CONFLICT DO NOTHING`)
    const grant = async (grantee: string, issuer: string, parent: string | null, policy: string, limit: string) =>
      (await db.query<{ id: string }>(
        `INSERT INTO circle.mandate (grantee, issuer, parent, power, policy, "from", "limit")
         VALUES ($1, $2, $3, 'approve-bill', $4, '2026-01-01', $5) RETURNING id::text`,
        [grantee, issuer, parent, policy, limit],
      )).rows[0].id
    const root = await grant('coordination', 'ag', null, 'm-2099-911/1', '300000')
    const mid = await grant('operations', 'coordination', root, 'm-2099-912/1', '200000')
    const deep = await grant('withheld-buyer', 'operations', mid, 'm-2099-913/1', '120000')
    const holder = 'holder@withheld.example'
    const member = 'member@withheld.example'
    // The member is one the coop knows, whom the root circle counts.
    await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Member') ON CONFLICT DO NOTHING`, [member])
    await db.query(`INSERT INTO circle.tenure (holder, role, circle) VALUES ($1, 'withheld-buyer', 'brand'), ($2, 'member', 'ag')`, [holder, member])

    // What the page reads of a mandate, as the app's role reads it for `actor`.
    const as = async (actor: string, id: string) => {
      await db.query('SAVEPOINT reading')
      try {
        await db.query('SET LOCAL ROLE cella_app')
        await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor])
        return await mandate(db, id)
      } finally {
        await db.query('ROLLBACK TO SAVEPOINT reading')
      }
    }

    assert.equal(await as(holder, deep), null, 'the mandate on their role is the structure, not theirs to read')
    assert.equal(await as(holder, mid), null, 'nor the link above it')

    const inside = await as(member, deep)
    assert.ok(inside)
    assert.deepEqual(inside.chain.map((k) => [k.id, k.depth, k.parent]), [[root, 0, null], [mid, 1, root], [deep, 2, mid]])
    assert.equal(inside.withheld, false, 'a member reads the whole chain, from the assembly\'s root')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a collective mandate holds only over the circles its scope covers: on Web over Web alone, on own over its circle, unscoped over every circle', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'Assembly', true) ON CONFLICT DO NOTHING`)
    for (const [id, name] of [['coordination', 'Coordination'], ['web', 'Web'], ['brand', 'Brand']]) {
      await db.query('INSERT INTO circle.circle (id, name) VALUES ($1, $2) ON CONFLICT DO NOTHING', [id, name])
    }
    const grant = (grantee: string, power: string, policy: string, scope: string | null) =>
      db.query(
        `INSERT INTO circle.mandate (grantee, issuer, parent, power, policy, "from", scope) VALUES ($1, 'ag', NULL, $2, $3, '2026-01-01', $4)`,
        [grantee, power, policy, scope],
      )
    await grant('brand', 'seat-member', 'm-2099-911/1', 'web')
    await grant('web', 'arrange-features', 'm-2099-912/1', 'own')
    await grant('coordination', 'seat-member', 'm-2099-913/1', null)
    const holds = async (circle: string, power: string, about: string) =>
      (await db.query<{ h: boolean }>(`SELECT circle.holds($1, $2, cella.verdict_date(), $3) AS h`, [circle, power, about])).rows[0].h
    assert.deepEqual(
      [await holds('brand', 'seat-member', 'web'), await holds('brand', 'seat-member', 'brand'), await holds('brand', 'seat-member', 'coordination')],
      [true, false, false],
    )
    assert.deepEqual([await holds('web', 'arrange-features', 'web'), await holds('web', 'arrange-features', 'brand')], [true, false])
    assert.deepEqual([await holds('coordination', 'seat-member', 'web'), await holds('coordination', 'seat-member', 'brand')], [true, true])
    assert.equal(await holds('web', 'seat-member', 'web'), false)
  } finally {
    await db.query('ROLLBACK')
  }
})
