// What a motion decides, alone, on a database holding only the app's
// core and this feat: a kind and an action that cites a motion are
// registered through the feat's register functions, an action is of a
// registered kind, fixed with the proposal, and `motion.proposes` checks
// the write proposed what its payload names; and `motion.empowers` carries
// an action only under a collective mandate whose scope covers the circle
// it concerns (`motion.concerns`). Run by `cella test slice motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()

const refused = async (sql: string, values: unknown[], says: RegExp) => {
  await db.query('BEGIN')
  try {
    await assert.rejects(db.query(sql, values), (e: Error & { code?: string }) => {
      assert.equal(e.code, '09000', e.message)
      assert.match(e.message, says)
      return true
    })
  } finally {
    await db.query('ROLLBACK')
  }
}

const proposes = async (payload: object) => (await db.query<{ r: string | null }>('SELECT motion.proposes($1) AS r', [payload])).rows[0].r

before(async () => {
  await db.connect()
  await db.query(`SELECT motion.register_carries('admit', 'Admit a member', '[{"name": "member", "label": "Address", "type": "text"}]', 'test:member:admit', 'test')`)
  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES
       ('m-2026-012', 'ag', 'camille@lanterne.example', 'Admit Inès', 'consent', 'consent', '2026-10-14', '2026-10-31'),
       ('m-2026-013', 'ag', 'camille@lanterne.example', 'Admit someone', 'consent', 'consent', '2026-10-24', '2026-11-07')`,
  )
})

after(async () => {
  await db.end()
})

test('only the app\'s core and this feat are migrated, and no kind is registered but the feat\'s own, adopting and ending a policy, and the test\'s', async () => {
  const { rows } = await db.query(`SELECT nspname FROM pg_namespace WHERE nspname IN ('membership', 'membership_motion')`)
  assert.deepEqual(rows, [])
  assert.deepEqual((await db.query('SELECT kind FROM motion.carries ORDER BY kind')).rows, [{ kind: 'admit' }, { kind: 'end' }, { kind: 'policy' }])
})

test('a kind registers through register_carries with the action carrying it out; a cite through register_cite with its power, and a guard through register_cite_guard covers those listed before it and after', async () => {
  assert.deepEqual((await db.query(`SELECT kind, label, fields, op, owner FROM motion.carries WHERE owner = 'test'`)).rows, [
    { kind: 'admit', label: 'Admit a member', fields: [{ name: 'member', label: 'Address', type: 'text' }], op: 'test:member:admit', owner: 'test' },
  ])
  await db.query('BEGIN')
  try {
    await db.query(`SELECT motion.register_cite('test:thing:adopt', 'adopt-thing', 'test')`)
    await db.query(`SELECT motion.register_cite_guard('motion.proposes(jsonb)', 'test')`)
    await db.query(`SELECT motion.register_cite('test:thing:approve', 'approve-thing', 'test')`)
    assert.deepEqual((await db.query('SELECT op, power, owner FROM motion.cites ORDER BY op')).rows, [
      { op: 'motion:policy:adopt', power: 'adopt-policy', owner: 'motion' },
      { op: 'motion:policy:end', power: 'end-policy', owner: 'motion' },
      { op: 'test:thing:adopt', power: 'adopt-thing', owner: 'test' },
      { op: 'test:thing:approve', power: 'approve-thing', owner: 'test' },
    ])
    const { rows } = await db.query(`SELECT op FROM cella.guard WHERE fn = 'motion.proposes(jsonb)'::regprocedure AND op LIKE 'test:%' ORDER BY op`)
    assert.deepEqual(rows, [{ op: 'test:thing:adopt' }, { op: 'test:thing:approve' }])
  } finally {
    await db.query('ROLLBACK')
  }
})

test('an action putting a motion registers through register_put, and a guard through register_ask_guard covers the proposal and every action putting one, listed before it and after', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`SELECT motion.register_put('test:member:apply', 'test')`)
    await db.query(`SELECT motion.register_ask_guard('motion.closes(jsonb)', 'test')`)
    await db.query(`SELECT motion.register_put('test:member:return', 'test')`)
    assert.deepEqual((await db.query(`SELECT op, owner FROM motion.puts WHERE owner = 'test' ORDER BY op`)).rows, [
      { op: 'test:member:apply', owner: 'test' },
      { op: 'test:member:return', owner: 'test' },
    ])
    const { rows } = await db.query(
      `SELECT op FROM cella.guard WHERE fn = 'motion.closes(jsonb)'::regprocedure AND owner = 'test' ORDER BY op`,
    )
    assert.deepEqual(rows, [{ op: 'motion:motion:propose' }, { op: 'test:member:apply' }, { op: 'test:member:return' }])
  } finally {
    await db.query('ROLLBACK')
  }
})

test('the register functions are a migration\'s, not the app\'s', async () => {
  const { rows } = await db.query(`SELECT has_function_privilege('cella_app', f, 'EXECUTE') AS may FROM unnest(ARRAY[
    'motion.register_carries(text, text, jsonb, text, text)', 'motion.register_cite(text, text, text)', 'motion.register_cite_guard(regprocedure, text)',
    'motion.register_put(text, text)', 'motion.register_ask_guard(regprocedure, text)']::regprocedure[]) f`)
  assert.deepEqual(rows, [{ may: false }, { may: false }, { may: false }, { may: false }, { may: false }])
})

test('an action is of a registered kind', async () => {
  await db.query('BEGIN')
  await assert.rejects(db.query(`INSERT INTO motion.action (motion, n, kind) VALUES ('m-2026-013', 1, 'crown')`), /action_kind_fkey/)
  await db.query('ROLLBACK')
})

test('an action is fixed with the proposal: none is added once a stance is given', async () => {
  await db.query(`INSERT INTO motion.action (motion, n, kind, args) VALUES ('m-2026-012', 1, 'admit', '{"member": "ines@lanterne.example", "shares": 20}')`)
  await db.query(`INSERT INTO motion.vote (receipt, motion, member, stance, at) VALUES (1, 'm-2026-012', 'yusuf@lanterne.example', 'consent', '2026-10-15')`)
  await refused(
    `INSERT INTO motion.action (motion, n, kind, args) VALUES ('m-2026-012', 2, 'admit', '{"member": "mallory@lanterne.example"}')`,
    [],
    /m-2026-012 has stances or is closed: what it decides is fixed/,
  )
})

test('motion.proposes refuses a proposal this write did not make, or one deciding otherwise than its payload', async () => {
  assert.match((await proposes({ motion: 'm-2026-012', actions: [{}] })) ?? '', /the write did not propose motion m-2026-012\. Propose a new motion\./)
  assert.equal(await proposes({ motion: 'nowhere' }), 'no motion nowhere. Name a motion the coop holds.')
})

test('an action is carried only under a collective mandate whose scope covers the circle it concerns: seats in Web, not in Brand, under seat-member on Web', async () => {
  await db.query('BEGIN')
  try {
    for (const [id, name] of [['coordination', 'Coordination'], ['web', 'Web'], ['brand', 'Brand']]) {
      await db.query('INSERT INTO circle.circle (id, name) VALUES ($1, $2) ON CONFLICT DO NOTHING', [id, name])
    }
    await db.query(`SELECT motion.register_carries('seat', 'Seat a member', '[{"name": "circle", "label": "Circle", "type": "text"}, {"name": "member", "label": "Address", "type": "text"}]', 'test:seat:add', 'test')`)
    await db.query(`SELECT motion.register_cite('test:seat:add', 'seat-member', 'test')`)
    await db.query(
      `INSERT INTO circle.mandate (grantee, issuer, parent, power, policy, "from", scope) VALUES ('coordination', circle.assembly(), NULL, 'seat-member', 'm-2099-920/1', '2026-01-01', 'web')`,
    )
    await db.query(
      `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES
         ('m-2099-921', 'coordination', 'camille@lanterne.example', 'Seat Sofia in Web', 'consent', 'consent', '2026-10-24', '2026-11-07'),
         ('m-2099-922', 'coordination', 'camille@lanterne.example', 'Seat Sofia in Brand', 'consent', 'consent', '2026-10-24', '2026-11-07')`,
    )
    const sofia = 'sofia@lanterne.example'
    await db.query(`INSERT INTO motion.action (motion, n, kind, args) VALUES ('m-2099-921', 1, 'seat', $1), ('m-2099-922', 1, 'seat', $2)`, [
      { circle: 'web', member: sofia },
      { circle: 'brand', member: sofia },
    ])
    const empowers = async (motion: string) => (await db.query<{ r: string | null }>('SELECT motion.empowers($1) AS r', [{ motion }])).rows[0].r
    assert.equal(await empowers('m-2099-921'), null)
    assert.equal(await empowers('m-2099-922'), 'coordination holds no collective mandate for seat-member, so its motion may not seat a member: it needs one covering brand')
    const concerns = async (op: string, args: object) =>
      (await db.query<{ c: string }>(`SELECT motion.concerns($1, $2, 'coordination') AS c`, [op, args])).rows[0].c
    // The cited write's payload names its circle, as the action did.
    assert.equal(await concerns('test:seat:add', { motion: 'm-2099-922', circle: 'brand', member: sofia }), 'brand')
    // A mandate adopted concerns the circle it marks, another policy the deciding circle's own,
    // and a write naming no circle the whole coop, the assembly's.
    assert.equal(await concerns('motion:policy:adopt', { kind: 'mandate', wording: 'The {circle: web} circle holds {power: seat-member}, to seat members, by motion' }), 'web')
    assert.equal(await concerns('motion:policy:adopt', { kind: 'rule', wording: 'Stand-ups are at 9:30' }), 'coordination')
    assert.equal(await concerns('test:member:admit', { member: sofia }), (await db.query<{ a: string }>('SELECT circle.assembly() AS a')).rows[0].a)
  } finally {
    await db.query('ROLLBACK')
  }
})
