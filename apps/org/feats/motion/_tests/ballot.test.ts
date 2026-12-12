// Open and secret ballots, alone, on a database holding only the app's
// core and this feat: election is built in by secret ballot; a motion
// keeps the ballot it was proposed by, as its payload names it; a stance
// on a secret ballot is logged by its commitment alone, one on an open
// ballot as given; and the app reads a secret ballot's stance only as its
// own member's, an open ballot's to whoever reads its circle. Run by `cella test slice motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const at = (name: string) => `${name}@lanterne.example`
const commitment = { $commit: '00'.repeat(32) }

const seals = async (payload: unknown) => (await db.query<{ r: string | null }>('SELECT motion.seals($1) AS r', [payload])).rows[0].r
const balloted = async (payload: unknown) => (await db.query<{ r: string | null }>('SELECT motion.balloted($1) AS r', [payload])).rows[0].r

// The motions' stances as the app reads them for a member.
async function reads(member: string): Promise<{ motion: string; member: string }[]> {
  await db.query('BEGIN')
  try {
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [member])
    return (await db.query(`SELECT motion, member FROM motion.vote WHERE motion IN ('m-2026-301', 'm-2026-302') ORDER BY receipt`)).rows
  } finally {
    await db.query('ROLLBACK')
  }
}

before(async () => {
  await db.connect()
  // A stub authority: every member reads the assembly's records by `read`,
  // as Lanterne's participants do, in place of core's, which reads seats.
  await db.query(`CREATE SCHEMA mandate`)
  await db.query(`CREATE FUNCTION mandate.may(actor text, power text, cents bigint, about text, day date) RETURNS boolean LANGUAGE sql STABLE RETURN false`)
  await db.query(
    `CREATE FUNCTION mandate.covered(actor text, power text, day date) RETURNS text[]
     LANGUAGE sql STABLE RETURN CASE WHEN power = 'read' THEN ARRAY(SELECT id FROM circle.circle) ELSE '{}' END`,
  )
  await db.query(`INSERT INTO cella.authority (fn, covered, owner) VALUES ('mandate.may(text, text, bigint, text, date)', 'mandate.covered(text, text, date)', 'test') ON CONFLICT (one) DO UPDATE SET fn = excluded.fn, covered = excluded.covered, owner = excluded.owner`)
  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, ballot, proposed, deadline) VALUES
       ('m-2026-301', 'ag', 'camille@lanterne.example', 'An action', 'majority', 'majority', 'open', '2026-10-20', '2026-11-03'),
       ('m-2026-302', 'ag', 'camille@lanterne.example', 'An election', 'majority', 'election', 'secret', '2026-10-20', '2026-11-03')`,
  )
  let receipt = 2000
  for (const motion of ['m-2026-301', 'm-2026-302']) {
    for (const [name, stance] of [['camille', 'for'], ['yusuf', 'against']]) {
      await db.query(`INSERT INTO motion.vote (receipt, motion, member, stance, at) VALUES ($1, $2, $3, $4, '2026-10-21')`, [
        ++receipt,
        motion,
        at(name),
        stance,
      ])
    }
  }
})

after(async () => {
  await db.end()
})

test('election is built in, a majority by secret ballot; the others are open', async () => {
  const { rows } = await db.query(`SELECT id, method, ballot FROM motion.procedure WHERE id IN ('consent', 'election', 'majority', 'two-thirds') ORDER BY id`)
  assert.deepEqual(rows, [
    { id: 'consent', method: 'consent', ballot: 'open' },
    { id: 'election', method: 'majority', ballot: 'secret' },
    { id: 'majority', method: 'majority', ballot: 'open' },
    { id: 'two-thirds', method: 'majority', ballot: 'open' },
  ])
})

test('motion.balloted refuses a proposal whose ballot is not its payload\'s', async () => {
  assert.equal(await balloted({ motion: 'm-2026-302', ballot: 'secret' }), null)
  assert.equal(await balloted({ motion: 'm-2026-302', ballot: 'open' }), 'motion m-2026-302 is taken by secret ballot, not open as its payload names. Name the ballot it is taken by.')
  assert.equal(await balloted({ motion: 'm-2026-301' }), 'motion m-2026-301 is taken by open ballot, not none as its payload names. Name the ballot it is taken by.')
})

test('motion.seals refuses a secret stance logged as given, and an open one logged by its commitment', async () => {
  assert.equal(await seals({ motion: 'm-2026-302', member: at('camille'), stance: commitment }), null)
  assert.equal(
    await seals({ motion: 'm-2026-302', member: at('camille'), stance: 'for' }),
    'motion m-2026-302 is a secret ballot: a stance on it is logged by its commitment alone. Commit to the stance.',
  )
  assert.equal(await seals({ motion: 'm-2026-301', member: at('camille'), stance: 'for' }), null)
  assert.equal(
    await seals({ motion: 'm-2026-301', member: at('camille'), stance: commitment }),
    'motion m-2026-301 is an open ballot: a stance on it is logged as given. Give the stance as it is.',
  )
})

test('the app reads every stance on an open ballot to whoever reads its circle, and on a secret one only the reader\'s own', async () => {
  assert.deepEqual(await reads(at('camille')), [
    { motion: 'm-2026-301', member: at('camille') },
    { motion: 'm-2026-301', member: at('yusuf') },
    { motion: 'm-2026-302', member: at('camille') },
  ])
  assert.deepEqual(await reads(at('yusuf')), [
    { motion: 'm-2026-301', member: at('camille') },
    { motion: 'm-2026-301', member: at('yusuf') },
    { motion: 'm-2026-302', member: at('yusuf') },
  ])
  assert.deepEqual(await reads(''), [], 'no one signed in reads any, as no one reads the motion\'s circle')
})

test('a stance is personal data of its member, kept as the books are, and the sweep\'s marker is a stance', async () => {
  const { rows } = await db.query(`SELECT class, subject FROM cella.personal WHERE schema = 'motion' AND tab = 'vote' AND col = 'stance'`)
  assert.deepEqual(rows, [{ class: 'books', subject: 'member' }])
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE motion.vote SET stance = 'redacted' WHERE member = $1`, [at('yusuf')])
  } finally {
    await db.query('ROLLBACK')
  }
})

// Ranked ballots (index.md, "Ranked ballots"): m-2026-303, open, by
// majority, offers three options; m-2026-304, secret, by election, two;
// m-2026-305, by consent, two, with a veto party on its roll; m-2026-306
// offers one.
const flaw = async (motion: string, ranks: unknown) =>
  (await db.query<{ r: string | null }>('SELECT motion.ballot_flaw($1, $2) AS r', [motion, JSON.stringify(ranks)])).rows[0].r
const stance = async (motion: string, member: string, ranks: unknown) =>
  (await db.query<{ s: string }>('SELECT motion.ballot_stance($1, $2, $3) AS s', [motion, member, JSON.stringify(ranks)])).rows[0].s
const casts = async (payload: unknown) => (await db.query<{ r: string | null }>('SELECT motion.casts($1) AS r', [payload])).rows[0].r
const stands = async (payload: unknown) => (await db.query<{ r: string | null }>('SELECT motion.stands($1) AS r', [payload])).rows[0].r

before(async () => {
  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, ballot, proposed, deadline) VALUES
       ('m-2026-303', 'ag', 'camille@lanterne.example', 'Where the workshop goes', 'majority', 'majority', 'open', '2026-10-20', '2026-11-03'),
       ('m-2026-304', 'ag', 'camille@lanterne.example', 'Who keeps the books', 'majority', 'election', 'secret', '2026-10-20', '2026-11-03'),
       ('m-2026-305', 'ag', 'camille@lanterne.example', 'Which van', 'consent', 'consent', 'open', '2026-10-20', '2026-11-03'),
       ('m-2026-306', 'ag', 'camille@lanterne.example', 'One way', 'majority', 'majority', 'open', '2026-10-20', '2026-11-03')`,
  )
  for (const [motion, n] of [['m-2026-303', 3], ['m-2026-304', 2], ['m-2026-305', 2], ['m-2026-306', 1]] as const) {
    for (let i = 1; i <= n; i++) {
      await db.query(`INSERT INTO motion.option (motion, n, proposer, text) VALUES ($1, $2, 'camille@lanterne.example', $3)`, [motion, i, `Way ${i}`])
    }
  }
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Camille'), ($2, 'Yusuf') ON CONFLICT DO NOTHING`, [at('camille'), at('yusuf')])
  await db.query(
    `INSERT INTO motion.roll (motion, member, veto) VALUES
       ('m-2026-303', $1, false), ('m-2026-304', $1, false), ('m-2026-305', $1, false), ('m-2026-305', $2, true)`,
    [at('camille'), at('yusuf')],
  )
})

test('a ranked ballot ranks every option and none of these, each once, from 1', async () => {
  assert.equal(await flaw('m-2026-303', { 2: 1, none: 2, 1: 3, 3: 4 }), null)
  assert.equal(await flaw('m-2026-303', { 1: 1, 2: 2, none: 3 }), "m-2026-303's ballot ranks every option and none of these. Rank option 3.")
  assert.equal(await flaw('m-2026-303', { 1: 1, 2: 2, 3: 3 }), "m-2026-303's ballot ranks every option and none of these. Rank none of these.")
  assert.equal(await flaw('m-2026-303', { 1: 1, 2: 2, 3: 3, 4: 4, none: 5 }), 'm-2026-303 offers no option 4. Rank options 1 to 3 and none of these.')
  assert.equal(await flaw('m-2026-303', { 1: 1, 2: 1, 3: 3, none: 4 }), 'rank 1 is given twice. Give each option a rank of its own.')
  assert.equal(await flaw('m-2026-303', { 1: 1, 2: 2, 3: 3, none: 5 }), 'a ranking of 3 options and none of these ranks from 1 to 4, not 5. Rank each from 1 to 4.')
  assert.equal(await flaw('m-2026-303', { 1: 1.5, 2: 2, 3: 3, none: 4 }), 'the rank 1.5 is no whole number. Rank each from 1.')
  assert.equal(
    await flaw('m-2026-303', { 1: 1, 2: 2, 3: 3, none: 2147483648 }),
    'a ranking of 3 options and none of these ranks from 1 to 4, not 2147483648. Rank each from 1 to 4.',
    'a rank past any integer is refused as out of range, never overflows',
  )
  assert.equal(
    await flaw('m-2026-303', { 1: -2147483649, 2: 2, 3: 3, none: 4 }),
    'a ranking of 3 options and none of these ranks from 1 to 4, not -2147483649. Rank each from 1 to 4.',
  )
  assert.match((await flaw('m-2026-303', [1, 2])) ?? '', /^a ballot ranks each option by its number and none of these/)
})

test('a ballot gives its stance: For above none of these, Against below it, and under consent Consent, Abstain or a veto party\'s Object', async () => {
  assert.equal(await stance('m-2026-303', at('camille'), { 2: 1, none: 2, 1: 3, 3: 4 }), 'for')
  assert.equal(await stance('m-2026-303', at('camille'), { none: 1, 2: 2, 1: 3, 3: 4 }), 'against')
  assert.equal(await stance('m-2026-303', at('camille'), { 1: 1, 2: 2, 3: 3, none: 2147483648 }), 'for', 'a rank past any integer compares, never overflows')
  assert.equal(await stance('m-2026-305', at('camille'), { 1: 1, none: 2, 2: 3 }), 'consent')
  assert.equal(await stance('m-2026-305', at('camille'), { none: 1, 1: 2, 2: 3 }), 'abstain')
  assert.equal(await stance('m-2026-305', at('yusuf'), { none: 1, 1: 2, 2: 3 }), 'object', 'a veto party ranking none of these first vetoes the motion')
})

test('motion.casts takes a ballot only on an open motion of two or more options, logged by its commitment on a secret one', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`SELECT set_config('cella.clock', '2026-10-22', true)`)
    await db.query(
      `INSERT INTO motion.ballot (receipt, motion, member, ranks, at) VALUES
         (3001, 'm-2026-303', $1, '{"1": 1, "2": 2, "3": 3, "none": 4}', '2026-10-22'),
         (3002, 'm-2026-304', $1, '{"1": 1, "2": 2, "none": 3}', '2026-10-22'),
         (3003, 'm-2026-303', $1, '{"1": 1, "2": 2, "none": 3}', '2026-10-22')`,
      [at('camille')],
    )
    const ranks = { 1: 1, 2: 2, 3: 3, none: 4 }
    const member = at('camille')
    assert.equal(await casts({ motion: 'm-2026-303', member, ranks, receipt: 3001 }), null)
    assert.equal(await casts({ motion: 'm-2026-399', member, ranks, receipt: 3001 }), 'no motion m-2026-399. Name a motion the coop holds.')
    assert.equal(await casts({ motion: 'm-2026-306', member, ranks, receipt: 3001 }), 'm-2026-306 offers 1 option: a ranked ballot weighs two or more. Give a stance on it.')
    assert.equal(await casts({ motion: 'm-2026-303', member, ranks: { ...ranks, 1: 2 }, receipt: 3001 }), "m-2026-303's ballot is cast otherwise than its payload names. Name the ballot the write cast.")
    assert.equal(await casts({ motion: 'm-2026-303', member, ranks: { 1: 1, 2: 2, none: 3 }, receipt: 3003 }), "m-2026-303's ballot ranks every option and none of these. Rank option 3.")
    assert.equal(await casts({ motion: 'm-2026-304', member, ranks: commitment, receipt: 3002 }), null)
    assert.equal(
      await casts({ motion: 'm-2026-304', member, ranks: { 1: 1, 2: 2, none: 3 }, receipt: 3002 }),
      'm-2026-304 is a secret ballot: its ballot is logged by its commitment alone. Commit to the ranks.',
    )
    assert.equal(
      await casts({ motion: 'm-2026-303', member, ranks: commitment, receipt: 3001 }),
      'm-2026-303 is an open ballot: its ballot is logged as cast. Give the ranks as they are.',
    )
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a stance on a motion of options is its member\'s latest ballot\'s, and the ranks are personal data kept as the books are', async () => {
  const { rows } = await db.query(`SELECT class, subject FROM cella.personal WHERE schema = 'motion' AND tab = 'ballot' AND col = 'ranks'`)
  assert.deepEqual(rows, [{ class: 'books', subject: 'member' }])
  await db.query('BEGIN')
  try {
    const member = at('camille')
    await db.query(`INSERT INTO motion.ballot (receipt, motion, member, ranks, at) VALUES (3101, 'm-2026-303', $1, '{"none": 1, "1": 2, "2": 3, "3": 4}', '2026-10-22')`, [member])
    await db.query(`INSERT INTO motion.vote (receipt, motion, member, stance, at) VALUES (3102, 'm-2026-303', $1, 'against', '2026-10-22'), (3103, 'm-2026-303', $1, 'for', '2026-10-22')`, [member])
    assert.equal(await stands({ motion: 'm-2026-303', member, receipt: 3102 }), null)
    assert.equal(await stands({ motion: 'm-2026-303', member, receipt: 3103 }), "m-2026-303 weighs options: a stance on it is its member's latest ballot's. Cast a ballot to give it.")
    assert.equal(await stands({ motion: 'm-2026-306', member, receipt: 3103 }), null, 'a motion of one option takes a stance as any does')
    await db.query(`UPDATE motion.ballot SET ranks = 'redacted' WHERE receipt = 3101`)
    assert.equal(
      await stands({ motion: 'm-2026-303', member, receipt: 3102 }),
      "m-2026-303 weighs options, and its member's latest ballot is redacted. Cast a ballot again to give a stance on it.",
    )
  } finally {
    await db.query('ROLLBACK')
  }
})
