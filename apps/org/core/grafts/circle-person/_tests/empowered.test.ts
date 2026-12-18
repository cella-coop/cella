// A mandate scoped to the record a tenure is held for, alone, on a
// database holding only the app's core: a tenure of a role may name the
// record it is held for, a Ref, and a mandate on the role scoped `held`
// lets its holder bind that record, as an end a write binds, and no other
// record of the same circle; once the tenure ends it binds none. The
// guard on every op with a power judges each end by `unbound`, which
// this asks of an op a scratch schema registers, binding a ward by its
// id, or each ward of a list by its own. A tenure held for a record seats
// its holder in no circle the role is a member of. Run by `cella test
// slice circle-person`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const ana = 'ana@example.org'
const day = '2026-06-01'
const op = 'held-test:task:file'

const unbound = async (ward: string | string[], on = day) =>
  (await db.query<{ why: string | null }>('SELECT circle_person.unbound($1, $2, $3, $4) AS why', [ana, op, { ward }, on])).rows[0].why
const may = async (power: string, about: string) =>
  (await db.query<{ may: boolean }>('SELECT circle_person.may($1, $2, NULL, $3, $4) AS may', [ana, power, about, day])).rows[0].may

// Each test stages its circles, the role, the kind of record, the
// binding, the tenure and the mandate in its own transaction and rolls
// them back: two wards, a and b, both Web's.
const staged = async () => {
  await db.query('BEGIN')
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'Assembly', true) ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.role (id, circle, name, holders) VALUES ('crew', '*', 'Warden', 1) ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Ana'), ('bo@example.org', 'Bo') ON CONFLICT DO NOTHING`, [ana])
  await db.query(`INSERT INTO cella.ref_kind (kind, owner) VALUES ('wards', 'held-test') ON CONFLICT DO NOTHING`)
  await db.query('CREATE SCHEMA held_test')
  await db.query(`CREATE FUNCTION held_test.circle_of(id text) RETURNS text LANGUAGE sql IMMUTABLE RETURN CASE id WHEN 'a' THEN 'web' WHEN 'b' THEN 'web' END`)
  await db.query(`SELECT circle_person.register_binding($1, 'ward', 'held_test.circle_of(text)', 'keep-ward', 'held-test', 'wards')`, [op])
  await db.query(`INSERT INTO circle.tenure (holder, role, circle, held, since) VALUES ($1, 'crew', 'web', 'wards/a', '2026-01-01')`, [ana])
  await db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, scope, "from") VALUES ('crew', 'ag', 'keep-ward', 'm-crew', 'held', '2026-01-01')`,
  )
}

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

test('a mandate scoped held lets a write bind the ward its tenure is held for, and refuses another of the same circle', async () => {
  await staged()
  try {
    assert.equal(await unbound('a'), null, 'the tenure is held for ward a, which the mandate covers')
    const why = (await unbound('b')) ?? ''
    assert.match(why, /^held-test:task:file binds a record of web: /, 'it names the op and ward b\'s circle')
    assert.match(why, /over wards\/a alone, the record its tenure is held for/, 'it says the mandate covers ward a alone')
    assert.match(why, /a tenure of crew held for the record the write binds/, 'and what would fix it')
    assert.equal(await may('keep-ward', 'web'), false, 'it covers no circle\'s records: a held mandate opens no rows')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('once the tenure is unseated, its mandate binds the ward no more', async () => {
  await staged()
  try {
    await db.query(`UPDATE circle.tenure SET until = '2026-03-01' WHERE holder = $1 AND held = 'wards/a'`, [ana])
    assert.equal(await unbound('a', '2026-02-01'), null, 'before its end it still binds it')
    assert.match((await unbound('a')) ?? '', /^held-test:task:file binds a record of web: /, 'after it, it is refused')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a payload member naming a list binds each record it names, in its order, and an empty one binds none', async () => {
  await staged()
  try {
    const owning = async (ward: unknown) =>
      (await db.query<{ circle: string | null; power: string | null }>('SELECT o.circle, o.power FROM circle_person.owning_of($1, $2) o', [op, { ward }])).rows
    assert.deepEqual((await owning(['a', 'b'])).slice(1), [{ circle: 'web', power: 'keep-ward' }, { circle: 'web', power: 'keep-ward' }], 'one end for each ward of the list')
    assert.equal((await owning([])).length, 1, 'an empty list binds none, so only the record\'s own circle is judged')
    assert.equal(await unbound(['a']), null, 'a list of ward a alone binds what the held mandate covers')
    assert.equal(await unbound([]), null, 'an empty list binds none')
    const why = (await unbound(['a', 'b'])) ?? ''
    assert.match(why, /^held-test:task:file binds a record of web: /, 'ward b, the second of the list, is judged by its own record')
    assert.match(why, /over wards\/a alone, the record its tenure is held for/, 'and refused, since the mandate covers ward a alone')
    assert.match((await unbound(['a', 'z'])) ?? '', /^held-test:task:file binds a record that is not there/, 'a ward not there is refused')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a role\'s cap counts the tenures held for one record, and a tenure names a record of a kind a slice keeps', async () => {
  await staged()
  try {
    await db.query(`INSERT INTO circle.tenure (holder, role, circle, held, since) VALUES ('bo@example.org', 'crew', 'web', 'wards/b', '2026-01-01')`)
    await db.query('SAVEPOINT cap')
    await assert.rejects(
      db.query(`INSERT INTO circle.tenure (holder, role, circle, held, since) VALUES ('bo@example.org', 'crew', 'web', 'wards/a', '2026-02-01')`),
      /the crew role is held by 1 at most in web for wards\/a, and this tenure would make 2 holders on 2026-02-01/,
      'one holder a ward: a second for ward a passes the cap, one for ward b does not',
    )
    await db.query('ROLLBACK TO SAVEPOINT cap')
    await assert.rejects(
      db.query(`INSERT INTO circle.tenure (holder, role, circle, held, since) VALUES ('bo@example.org', 'crew', 'web', 'nothings/x', '2026-01-01')`),
      /a tenure is held for a record of a kind a slice keeps, and nothings\/x is of none/,
    )
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a tenure held for a record seats no one through its role\'s membership of a circle', async () => {
  await staged()
  try {
    await db.query(`INSERT INTO circle.circle (id, name) VALUES ('coord', 'Coordination') ON CONFLICT DO NOTHING`)
    await db.query(`INSERT INTO circle.member (circle, role, since) VALUES ('coord', 'crew', '2026-01-01')`)
    await db.query(`INSERT INTO circle.tenure (holder, role, circle, since) VALUES ('bo@example.org', 'crew', 'web', '2026-01-01')`)
    await db.query(
      `INSERT INTO circle.mandate (grantee, issuer, power, policy, scope, "from") SELECT circle.circle_role('coord', 'participant'), 'ag', 'join-meeting', 'm-join', 'coord', '2026-01-01'`,
    )
    const seated = (await db.query<{ member: string }>(`SELECT circle.seated('coord', $1) AS member`, [day])).rows.map((r) => r.member)
    assert.deepEqual(seated, ['bo@example.org'], 'the role\'s membership seats Bo, who holds it for no record, and not Ana, who holds it for ward a')
    const seats = (await db.query(`SELECT FROM circle.seat WHERE circle = 'coord' AND member = $1`, [ana])).rowCount
    assert.equal(seats, 0, 'Ana has no seat in coordination')
    const sits = (await db.query<{ sits: boolean }>(`SELECT circle_person.sits_in($1, 'coord', $2) AS sits`, [ana, day])).rows[0].sits
    assert.equal(sits, false, 'she sits on none of its motions')
    assert.equal(await may('join-meeting', 'coord'), false, 'nor holds the participant\'s mandates of coordination, which a seat there holds')
  } finally {
    await db.query('ROLLBACK')
  }
})
