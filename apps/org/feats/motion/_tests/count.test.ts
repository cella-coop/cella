// The count of a motion of two or more options (index.md, "The count"),
// alone, on a database holding only the app's core and this feat: the
// surplus vote counted both ways, Ranked Pairs choosing the training fund
// and instant runoff the tool library; a Condorcet cycle Ranked Pairs
// resolves at its weakest pair; pairs of equal margin whose order turns
// the winner, ending tied; none of these chosen, carrying nothing; an
// option short of two thirds, not carried; and a secret motion's count
// sealed until its close. Run by `cella test slice motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const at = (name: string) => `${name}@lanterne.example`
let receipt = 5000

interface Counted {
  method: string | null
  rows: Record<string, unknown>[] | null
  chosen: string | null
  tied: string[] | null
  outcome: string | null
}

const counts = async (motion: string): Promise<Counted> =>
  (await db.query<Counted>('SELECT method, rows, chosen, tied, outcome FROM motion.option_count($1)', [motion])).rows[0]
const chosen = async (motion: string) => (await db.query<{ c: number | null }>('SELECT motion.chosen($1) AS c', [motion])).rows[0].c
const passes = async (motion: string) => (await db.query<{ p: boolean | null }>('SELECT motion.passes($1) AS p', [motion])).rows[0].p

// A motion of `options` options by `procedure`, each ballot its ranks
// cast as many times as it says by members of its own, each giving the
// stance its ballot gives; closed, those members counted, unless it is
// left open.
async function motion(id: string, procedure: string, options: number, ballots: [number, Record<string, number>][], open = false) {
  const { rows } = await db.query<{ method: string; ballot: string }>('SELECT method, ballot FROM motion.procedure WHERE id = $1', [procedure])
  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, ballot, proposed, deadline)
     VALUES ($1, 'ag', $2, 'Where the surplus goes', $3, $4, $5, '2026-10-20', '2026-11-03')`,
    [id, at('camille'), rows[0].method, procedure, rows[0].ballot],
  )
  for (let i = 1; i <= options; i++) {
    await db.query(`INSERT INTO motion.option (motion, n, proposer, text) VALUES ($1, $2, $3, $4)`, [id, i, at('camille'), `Way ${i}`])
  }
  const members: string[] = []
  for (const [times, ranks] of ballots) {
    for (let k = 0; k < times; k++) {
      const member = at(`${id}-${members.length + 1}`)
      members.push(member)
      await db.query(`INSERT INTO motion.ballot (receipt, motion, member, ranks, at) VALUES ($1, $2, $3, $4, '2026-10-22')`, [++receipt, id, member, JSON.stringify(ranks)])
      await db.query(`INSERT INTO motion.vote (receipt, motion, member, stance, at) VALUES ($1, $2, $3, motion.ballot_stance($2, $3, $4), '2026-10-22')`, [
        ++receipt,
        id,
        member,
        JSON.stringify(ranks),
      ])
    }
  }
  for (const member of members) {
    await db.query(`INSERT INTO motion.roll (motion, member, veto) VALUES ($1, $2, false)`, [id, member])
  }
  if (!open) {
    await db.query(`UPDATE motion.motion SET closed = '2026-11-03', cutoff = 9000000 WHERE id = $1`, [id])
    for (const member of members) {
      await db.query(`INSERT INTO motion.counted (motion, member) VALUES ($1, $2)`, [id, member])
    }
  }
}

// Lanterne's surplus vote: the tool library (1), the training fund (2)
// and the solidarity fund (3), none of these last on every ballot.
const surplus: [number, Record<string, number>][] = [
  [4, { 1: 1, 2: 2, 3: 3, none: 4 }],
  [3, { 3: 1, 2: 2, 1: 3, none: 4 }],
  [2, { 2: 1, 1: 2, 3: 3, none: 4 }],
]

before(async () => {
  await db.connect()
  // A stub authority: every member reads the assembly's records by `read`,
  // in place of core's, which reads seats.
  await db.query(`CREATE SCHEMA mandate`)
  await db.query(`CREATE FUNCTION mandate.may(actor text, power text, cents bigint, about text, day date) RETURNS boolean LANGUAGE sql STABLE RETURN false`)
  await db.query(
    `CREATE FUNCTION mandate.covered(actor text, power text, day date) RETURNS text[]
     LANGUAGE sql STABLE RETURN CASE WHEN power = 'read' THEN ARRAY(SELECT id FROM circle.circle) ELSE '{}' END`,
  )
  await db.query(
    `INSERT INTO cella.authority (fn, covered, owner) VALUES ('mandate.may(text, text, bigint, text, date)', 'mandate.covered(text, text, date)', 'test')
     ON CONFLICT (one) DO UPDATE SET fn = excluded.fn, covered = excluded.covered, owner = excluded.owner`,
  )
  await db.query(`INSERT INTO motion.procedure (id, label, method, ranked) VALUES ('runoff', 'Runoff', 'majority', 'instant-runoff')`)
  await motion('m-2026-401', 'majority', 3, surplus)
  await motion('m-2026-402', 'runoff', 3, surplus)
  // A Condorcet cycle: the first beats the second six to three, the
  // second the third seven to two, the third the first five to four.
  await motion('m-2026-403', 'majority', 3, [
    [4, { 1: 1, 2: 2, 3: 3, none: 4 }],
    [3, { 2: 1, 3: 2, 1: 3, none: 4 }],
    [2, { 3: 1, 1: 2, 2: 3, none: 4 }],
  ])
  // A cycle of equal margins: each beats the next two to one.
  await motion('m-2026-404', 'majority', 3, [
    [1, { 1: 1, 2: 2, 3: 3, none: 4 }],
    [1, { 2: 1, 3: 2, 1: 3, none: 4 }],
    [1, { 3: 1, 1: 2, 2: 3, none: 4 }],
  ])
  await motion('m-2026-405', 'majority', 2, [
    [2, { none: 1, 1: 2, 2: 3 }],
    [1, { 1: 1, 2: 2, none: 3 }],
  ])
  await motion('m-2026-406', 'two-thirds', 2, [
    [3, { 1: 1, none: 2, 2: 3 }],
    [2, { none: 1, 1: 2, 2: 3 }],
  ])
  await motion('m-2026-407', 'election', 2, [[2, { 1: 1, 2: 2, none: 3 }]], true)
  await motion('m-2026-408', 'majority', 2, [])
})

after(async () => {
  await db.end()
})

test('Ranked Pairs chooses the training fund in the surplus vote, which beats each other head to head', async () => {
  const c = await counts('m-2026-401')
  assert.equal(c.method, 'ranked-pairs')
  assert.deepEqual([c.chosen, c.tied, c.outcome], ['2', null, 'carried'])
  const pair = (a: string, b: string) => c.rows?.find((p) => p.a === a && p.b === b)
  assert.deepEqual(pair('2', '1'), { a: '2', b: '1', n: 5, won: true, locked: true })
  assert.deepEqual(pair('1', '2'), { a: '1', b: '2', n: 4, won: false, locked: null })
  assert.deepEqual(pair('2', '3'), { a: '2', b: '3', n: 6, won: true, locked: true })
  assert.deepEqual(pair('1', '3'), { a: '1', b: '3', n: 6, won: true, locked: true })
  assert.deepEqual(pair('1', 'none'), { a: '1', b: 'none', n: 9, won: true, locked: true })
  assert.deepEqual(pair('none', '1'), { a: 'none', b: '1', n: 0, won: false, locked: null })
  assert.equal(c.rows?.length, 12, 'every ordered pair of four candidates')
  assert.equal(await chosen('m-2026-401'), 2)
  assert.equal(await passes('m-2026-401'), true)
})

test('instant runoff chooses the tool library in the same vote, round by round', async () => {
  const c = await counts('m-2026-402')
  assert.equal(c.method, 'instant-runoff')
  assert.deepEqual([c.chosen, c.tied, c.outcome], ['1', null, 'carried'])
  assert.deepEqual(
    c.rows?.map((r) => [r.round, r.candidate, r.n, r.gone]),
    [
      [1, '1', 4, false],
      [1, '2', 2, false],
      [1, '3', 3, false],
      [1, 'none', 0, true],
      [2, '1', 4, false],
      [2, '2', 2, true],
      [2, '3', 3, false],
      [3, '1', 6, false],
      [3, '3', 3, false],
    ],
  )
  assert.equal(await chosen('m-2026-402'), 1)
})

test('Ranked Pairs resolves a Condorcet cycle by leaving out its weakest pair', async () => {
  const c = await counts('m-2026-403')
  assert.deepEqual([c.chosen, c.outcome], ['1', 'carried'])
  const weakest = c.rows?.find((p) => p.a === '3' && p.b === '1')
  assert.deepEqual(weakest, { a: '3', b: '1', n: 5, won: true, locked: false }, 'the third over the first, by one, would close the cycle')
})

test('pairs of equal margin whose order turns the winner end the count tied', async () => {
  const c = await counts('m-2026-404')
  assert.deepEqual([c.chosen, c.tied, c.outcome], [null, ['1', '2', '3'], 'tied'])
  assert.equal(c.rows?.find((p) => p.a === '1' && p.b === '2')?.locked, null, 'locked or not as the order falls')
  assert.equal(c.rows?.find((p) => p.a === '1' && p.b === 'none')?.locked, true)
  assert.equal(await chosen('m-2026-404'), null)
  assert.equal(await passes('m-2026-404'), false)
})

test('none of these chosen carries nothing', async () => {
  const c = await counts('m-2026-405')
  assert.deepEqual([c.chosen, c.outcome], ['none', 'none'])
  assert.equal(await chosen('m-2026-405'), null)
  assert.equal(await passes('m-2026-405'), false)
})

test('an option chosen short of two thirds against none of these is not carried', async () => {
  const c = await counts('m-2026-406')
  assert.deepEqual([c.chosen, c.outcome], ['1', 'not-carried'])
  assert.equal(await chosen('m-2026-406'), null)
})

test('a motion where no ballot counts has a count but no outcome', async () => {
  const c = await counts('m-2026-408')
  assert.deepEqual([c.method, c.chosen, c.outcome], ['ranked-pairs', null, null])
})

test('a secret motion\'s count is sealed from its readers until its close', async () => {
  const read = async (motion: string) => {
    await db.query('BEGIN')
    try {
      await db.query('SET LOCAL ROLE cella_app')
      await db.query(`SELECT set_config('cella.actor', $1, true)`, [at('camille')])
      return (await db.query('SELECT method, outcome FROM motion.option_tally($1)', [motion])).rows
    } finally {
      await db.query('ROLLBACK')
    }
  }
  assert.deepEqual(await read('m-2026-407'), [{ method: null, outcome: null }], 'sealed while open, every field null')
  assert.deepEqual(await read('m-2026-401'), [{ method: 'ranked-pairs', outcome: 'carried' }], 'an open motion\'s, closed, is read')
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE motion.motion SET closed = '2026-11-03', cutoff = 9000000 WHERE id = 'm-2026-407'`)
    await db.query('SAVEPOINT closed')
    await db.query('SET LOCAL ROLE cella_app')
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [at('camille')])
    assert.deepEqual((await db.query(`SELECT method FROM motion.option_tally('m-2026-407')`)).rows, [{ method: 'ranked-pairs' }], 'read once closed')
  } finally {
    await db.query('ROLLBACK')
  }
})
