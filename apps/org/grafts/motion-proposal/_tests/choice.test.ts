// Choices among proposals, on a database holding the app's core, the
// motion and proposal feats and this graft: a ballot is refused where its
// method does not take it, each reason saying what would fix it; a
// ballot gives For where it puts a proposal above keeping things as they
// are, Against where it puts none there, and under consent Consent,
// Abstain or a veto party's Object; each method counts as the doc's
// examples do, Lanterne's nine ballots on the year's surplus, the
// assembly's choice policy set to each method in turn; a tie adopts
// nothing, nor does a proposal chosen that loses head to head to keeping
// things as they are under a majority, which under consent the count
// alone decides; and a cast folds as its entry names it. Run by
// `cella test slice motion-proposal`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const at = (n: number) => `member${n}@lanterne.example`
const guard = async (fn: string, payload: object) => (await db.query<{ r: string | null }>(`SELECT ${fn}($1) AS r`, [payload])).rows[0].r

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
let receipt = 5000
let number = 400

// The assembly's choice policy counts by each method in turn, one a
// month: a choice proposed on a method's day is counted by it.
const methods = ['plurality', 'approval', 'score', 'star', 'instant-runoff', 'schulze', 'majority-judgment', 'quadratic']
const day = (method: string) => `2026-${String(methods.indexOf(method) + 1).padStart(2, '0')}-02`

// A choice counted by `method`, put to `procedure`, weighing p-7, p-8 and
// p-9 at their first revision, nine members on its roll; returns its id.
async function choice(method: string, procedure = 'majority', weighs = ['p-7', 'p-8', 'p-9']): Promise<string> {
  const id = `m-2026-${++number}`
  const consent = procedure === 'consent'
  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES ($1, 'ag', $2, 'The surplus', $3, $4, $5, '2026-11-16')`,
    [id, at(1), consent ? 'consent' : 'majority', procedure, day(method)],
  )
  await db.query(`INSERT INTO motion.action (motion, n, kind, args) VALUES ($1, 1, 'choice', '{}')`, [id])
  for (const p of weighs) {
    await db.query(`INSERT INTO motion_proposal.consideration (motion, proposal, revision, considered) VALUES ($1, $2, 1, $3)`, [id, p, day(method)])
  }
  for (let n = 1; n <= 9; n++) {
    await db.query(`INSERT INTO motion.roll (circle, motion, member) VALUES ('ag', $1, $2)`, [id, at(n)])
  }
  return id
}

// The ballots, member by member, each its marks.
async function cast(motion: string, ballots: object[]): Promise<void> {
  let n = 0
  for (const marks of ballots) {
    await db.query(`INSERT INTO motion_proposal.ballot (circle, receipt, motion, member, marks, at) VALUES ('ag', $1, $2, $3, $4, '2026-11-03')`, [
      ++receipt,
      motion,
      at(++n),
      JSON.stringify(marks),
    ])
  }
}

const times = <T>(k: number, x: T): T[] => Array.from({ length: k }, () => x)
const outcome = async (motion: string) => (await db.query<{ chosen: string | null; tied: string[] | null }>('SELECT * FROM motion_proposal.outcome($1)', [motion])).rows[0]
const adopted = async (motion: string) => (await db.query<{ proposal: string | null }>('SELECT proposal FROM motion_proposal.adopted($1)', [motion])).rows[0]?.proposal ?? null
const rounds = async (motion: string) =>
  (await db.query<{ round: number; option: string; value: string }>('SELECT * FROM motion_proposal.rounds($1) ORDER BY round, option', [motion])).rows.map(
    (r) => `${r.round} ${r.option} ${Number(r.value)}`,
  )

// Lanterne's nine on the surplus, by the doc: four like the tool library
// best, then the training fund; three the solidarity fund, then the
// training fund; two the training fund, then the tool library.
const scores = [...times(4, { 'p-7': 5, 'p-8': 3 }), ...times(3, { 'p-9': 5, 'p-8': 3 }), ...times(2, { 'p-8': 5, 'p-7': 2 })]

// The same nine, ranking: four p-7, p-8, p-9; three p-9, p-8, p-7; two
// p-8, p-7, p-9; none ranking keeping things as they are.
const ranks = [...times(4, { 'p-7': 1, 'p-8': 2, 'p-9': 3 }), ...times(3, { 'p-9': 1, 'p-8': 2, 'p-7': 3 }), ...times(2, { 'p-8': 1, 'p-7': 2, 'p-9': 3 })]

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-11-03'`)
  for (let n = 1; n <= 9; n++) {
    await db.query('INSERT INTO person.person (circle, address, name) VALUES (\'ag\', $1, $2)', [at(n), `Member ${n}`])
  }
  // The assembly's choice policies, one a month, each counting by one
  // method, quadratic's a hundred voice credits each.
  for (const [i, method] of methods.entries()) {
    await db.query(`INSERT INTO motion_proposal.choices (circle, policy, "from", method, credits, adopted) VALUES ('ag', $1, $2, $3, $4, $2::date - 1)`, [
      `m-2026-00${i + 1}/1`,
      day(method),
      method,
      method === 'quadratic' ? 100 : null,
    ])
  }
})

after(async () => {
  await db.end()
})

test('plurality counts each ballot for the one option it marks, and a tie adopts nothing', async () => {
  const m = await choice('plurality')
  await cast(m, [...times(4, { 'p-7': 1 }), ...times(3, { 'p-9': 1 }), ...times(2, { 'p-8': 1 })])
  assert.deepEqual(await rounds(m), ['1 keep 0', '1 p-7 4', '1 p-8 2', '1 p-9 3'])
  assert.deepEqual(await outcome(m), { chosen: 'p-7', tied: null })
  assert.equal(await adopted(m), 'p-7')

  const t = await choice('plurality')
  await cast(t, [...times(3, { 'p-7': 1 }), ...times(3, { 'p-8': 1 }), ...times(2, { 'p-9': 1 })])
  assert.deepEqual(await outcome(t), { chosen: null, tied: ['p-7', 'p-8'] })
  assert.equal(await adopted(t), null, 'a tie for the win adopts nothing')
})

test('approval counts each option\'s approvals', async () => {
  const m = await choice('approval')
  await cast(m, [...times(4, { 'p-7': 1, 'p-8': 1 }), ...times(3, { 'p-9': 1, 'p-8': 1 }), ...times(2, { 'p-8': 1 })])
  assert.deepEqual(await rounds(m), ['1 keep 0', '1 p-7 4', '1 p-8 9', '1 p-9 3'])
  assert.equal(await adopted(m), 'p-8')
})

test('score totals the scores, and a proposal chosen that loses head to head to keeping things as they are is not adopted', async () => {
  const m = await choice('score')
  await cast(m, scores)
  assert.deepEqual(await rounds(m), ['1 keep 0', '1 p-7 24', '1 p-8 31', '1 p-9 15'])
  assert.equal(await adopted(m), 'p-8')

  const k = await choice('score')
  await cast(k, [...times(2, { 'p-7': 5 }), ...times(3, { 'p-7': 3, keep: 4 })])
  assert.deepEqual(await outcome(k), { chosen: 'p-7', tied: null })
  const carries = await db.query<{ c: boolean }>(`SELECT motion_proposal.carries($1, 'p-7') AS c`, [k])
  assert.equal(carries.rows[0].c, false, 'two prefer p-7 to keeping things as they are, three keeping them')
  assert.equal(await adopted(k), null)

  const keep = await choice('plurality')
  await cast(keep, [...times(5, { keep: 1 }), ...times(4, { 'p-7': 1 })])
  assert.deepEqual(await outcome(keep), { chosen: 'keep', tied: null })
  assert.equal(await adopted(keep), null, 'keeping things as they are chosen adopts nothing')
})

test('STAR runs off the two highest scored, each counting the ballots scoring it above the other', async () => {
  const m = await choice('star')
  await cast(m, scores)
  assert.deepEqual(await rounds(m), ['1 keep 0', '1 p-7 24', '1 p-8 31', '1 p-9 15', '2 p-7 4', '2 p-8 5'])
  assert.equal(await adopted(m), 'p-8')

  const t = await choice('star')
  await cast(t, [...times(2, { 'p-7': 5, 'p-8': 1, 'p-9': 1 }), { 'p-8': 5, 'p-9': 5 }])
  assert.deepEqual(await outcome(t), { chosen: null, tied: ['p-7', 'p-8', 'p-9'] }, 'second place tied, and tied head to head too, leaves three for the runoff\'s two places')

  // Three tie for second, p-8, p-9 and keeping things as they are: p-8
  // beats each head to head and goes to the runoff; where none beats
  // each other, all four are tied.
  const three = await choice('star')
  await cast(three, [{ 'p-7': 5, 'p-8': 2, 'p-9': 1, keep: 1 }, { 'p-7': 5, 'p-8': 1, keep: 3 }, { 'p-8': 1, 'p-9': 3 }])
  assert.deepEqual(await rounds(three), ['1 keep 4', '1 p-7 10', '1 p-8 4', '1 p-9 4', '2 p-7 2', '2 p-8 1'])
  const ring = await choice('star')
  await cast(ring, [{ 'p-7': 5, 'p-8': 3 }, { 'p-7': 5, 'p-9': 3 }, { 'p-7': 0, keep: 3 }])
  assert.deepEqual(await outcome(ring), { chosen: null, tied: ['keep', 'p-7', 'p-8', 'p-9'] })

  // p-8 and p-9 tie for second, and two ballots score p-9 above p-8, one p-8 above p-9: p-9 goes to the runoff.
  const h = await choice('star')
  await cast(h, [{ 'p-7': 5, 'p-8': 3 }, { 'p-7': 5, 'p-9': 1 }, { 'p-8': 1, 'p-9': 3 }])
  assert.deepEqual(await rounds(h), ['1 keep 0', '1 p-7 10', '1 p-8 4', '1 p-9 4', '2 p-7 2', '2 p-9 1'])
  assert.equal(await adopted(h), 'p-7')
})

test('a ballot gives For where it puts a proposal above keeping things as they are, and Against where it puts none there', async () => {
  const m = await choice('score')
  const stance = async (marks: object) => (await db.query<{ s: string }>('SELECT motion_proposal.stance($1, $2, $3) AS s', [m, at(1), marks])).rows[0].s
  assert.equal(await stance({ 'p-7': 2 }), 'for')
  assert.equal(await stance({ 'p-7': 2, keep: 2 }), 'against')
  assert.equal(await stance({ keep: 1 }), 'against')
  assert.equal(await stance({}), 'against')
})

test('a ballot its method does not take is refused, saying what would fix it', async () => {
  const flaw = async (motion: string, marks: unknown) =>
    (await db.query<{ r: string | null }>('SELECT motion_proposal.ballot_flaw($1, $2) AS r', [motion, JSON.stringify(marks)])).rows[0].r
  const p = await choice('plurality')
  assert.equal(await flaw(p, { 'p-7': 1 }), null)
  assert.equal(await flaw(p, { 'p-7': 1, 'p-8': 1 }), 'a plurality ballot marks one option 1, not 2: mark the one you choose')
  assert.equal(await flaw(p, { 'p-4': 1 }), `${p} does not weigh p-4: mark p-7, p-8, p-9, keep`)
  assert.equal(await flaw(p, { 'p-7': 1.5 }), 'the mark 1.5 is not a whole number')
  const a = await choice('approval')
  assert.equal(await flaw(a, { 'p-7': 0 }), 'an approval ballot approves at least one option')
  assert.equal(await flaw(a, { 'p-7': 2 }), 'an approval ballot marks each option 1 to approve it, or 0')
  const s = await choice('score')
  assert.equal(await flaw(s, { 'p-7': 6 }), 'a score ballot gives each option from 0 to 5, not 6')
})

test('a cast is refused off a choice, on one weighing fewer than two, off the roll, as other than its payload names; a stance on a choice is its ballot\'s', async () => {
  await db.query(`INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES ('m-2026-499', 'ag', $1, 'Plain', 'majority', 'majority', '2026-11-02', '2026-11-16')`, [at(1)])
  assert.equal(await guard('motion_proposal.casts', { motion: 'm-2026-499', member: at(1), marks: {} }), 'm-2026-499 is no choice among proposals: give a stance on it')
  const one = await choice('plurality', 'majority', ['p-7'])
  assert.equal(
    await guard('motion_proposal.casts', { motion: one, member: at(1), marks: {} }),
    `${one} weighs 1 proposals: a choice weighs two or more, each weighed before its first ballot`,
  )
  const m = await choice('plurality')
  assert.equal(await guard('motion_proposal.casts', { motion: m, member: 'nobody@lanterne.example', marks: {} }), `the member is not on the roll of motion ${m}. Vote on a motion whose roll you are on.`)
  await cast(m, [{ 'p-7': 1, 'p-8': 1 }])
  assert.equal(await guard('motion_proposal.casts', { motion: m, member: at(1), marks: { 'p-7': 1 }, receipt }), `${m}'s ballot is cast otherwise than its payload names`)
  assert.equal(
    await guard('motion_proposal.casts', { motion: m, member: at(1), marks: { 'p-7': 1, 'p-8': 1 }, receipt }),
    'a plurality ballot marks one option 1, not 2: mark the one you choose',
  )

  await db.query(`INSERT INTO motion.vote (receipt, motion, member, stance, at) VALUES ($1, $2, $3, 'against', '2026-11-03')`, [++receipt, m, at(1)])
  assert.equal(
    await guard('motion_proposal.stands', { motion: m, member: at(1), receipt }),
    `${m} is a choice among proposals: a stance on it is its member's ballot's, given as they cast it`,
  )
  await db.query(`INSERT INTO motion.vote (receipt, motion, member, stance, at) VALUES ($1, $2, $3, 'for', '2026-11-03')`, [++receipt, m, at(1)])
  assert.equal(await guard('motion_proposal.stands', { motion: m, member: at(1), receipt }), null)

  // A latest ballot erasure redacted is none cast: a stance is refused,
  // naming the cast that gives it, not read as marks.
  await db.query(`INSERT INTO motion_proposal.ballot (circle, receipt, motion, member, marks, at) VALUES ('ag', $1, $2, $3, 'redacted', '2026-11-03')`, [++receipt, m, at(2)])
  await db.query(`INSERT INTO motion.vote (receipt, motion, member, stance, at) VALUES ($1, $2, $3, 'for', '2026-11-03')`, [++receipt, m, at(2)])
  assert.equal(
    await guard('motion_proposal.stands', { motion: m, member: at(2), receipt }),
    `${m} is a choice among proposals: its member's latest ballot is redacted, so cast a ballot again to give a stance on it`,
  )
})

test('a motion carries one choice, never beside an adoption, naming no method of its own', async () => {
  const b = await choice('plurality')
  await db.query(`INSERT INTO motion.action (motion, n, kind, args) VALUES ($1, 2, 'proposal', '{"revision": "p-7@1"}')`, [b])
  assert.equal(
    await guard('motion_proposal.chooses', { motion: b }),
    `${b} adopts a proposal and chooses among proposals: a choice weighs every proposal, the one it would adopt too`,
  )
  assert.equal(await guard('motion_proposal.chooses', { motion: await choice('approval') }), null)
  const named = await choice('approval')
  await db.query(`UPDATE motion.action SET args = '{"method": "schulze"}' WHERE motion = $1`, [named])
  assert.equal(
    await guard('motion_proposal.chooses', { motion: named }),
    `a choice is counted by its circle's voting method, approval in ag on ${day('approval')}: it names none of its own`,
  )
})

test('under consent a choice is counted by its circle\'s method and its winner adopted, and a single proposal is decided by consent', async () => {
  const c = await choice('instant-runoff', 'consent')
  assert.equal(await guard('motion_proposal.chooses', { motion: c }), null, 'a choice is put to consent')
  await cast(c, ranks)
  assert.deepEqual((await rounds(c)).slice(-2), ['3 p-7 6', '3 p-9 3'])
  assert.equal(await adopted(c), 'p-7')
  await db.query(`UPDATE motion.roll SET veto = true WHERE motion = $1 AND member = $2`, [c, at(9)])
  const stance = async (member: string, marks: object) => (await db.query<{ s: string }>('SELECT motion_proposal.stance($1, $2, $3) AS s', [c, member, marks])).rows[0].s
  assert.equal(await stance(at(1), { 'p-7': 1 }), 'consent')
  assert.equal(await stance(at(1), { keep: 1, 'p-7': 2 }), 'abstain', 'one preferring things as they are leaves it to the count')
  assert.equal(await stance(at(9), { keep: 1, 'p-7': 2 }), 'object', 'a veto party preferring things as they are vetoes it')
  for (let n = 1; n <= 9; n++) {
    await db.query(`INSERT INTO motion.vote (receipt, motion, member, stance, at) VALUES ($1, $2, $3, 'consent', '2026-11-03')`, [++receipt, c, at(n)])
  }
  assert.equal((await db.query<{ p: boolean }>('SELECT motion.passes($1) AS p', [c])).rows[0].p, true)

  // The count, not the head to head, decides it under consent: three
  // prefer keeping things as they are to p-7, two p-7, and p-7 is adopted.
  const k = await choice('score', 'consent')
  await cast(k, [...times(2, { 'p-7': 5 }), ...times(3, { 'p-7': 3, keep: 4 })])
  assert.deepEqual(await outcome(k), { chosen: 'p-7', tied: null })
  assert.equal(await adopted(k), 'p-7')
  const keep = await choice('plurality', 'consent')
  await cast(keep, [...times(5, { keep: 1 }), ...times(4, { 'p-7': 1 })])
  assert.equal(await adopted(keep), null, 'keeping things as they are chosen adopts nothing')

  // One proposal alone is no choice: its members consent or object.
  await db.query(`INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES ('m-2026-498', 'ag', $1, 'One', 'consent', 'consent', '2026-11-02', '2026-11-16')`, [at(1)])
  await db.query(`INSERT INTO motion.action (motion, n, kind, args) VALUES ('m-2026-498', 1, 'proposal', '{"revision": "p-7@1"}')`)
  assert.equal(await guard('motion_proposal.chooses', { motion: 'm-2026-498' }), null)
  assert.equal(await guard('motion_proposal.casts', { motion: 'm-2026-498', member: at(1), marks: {} }), 'm-2026-498 is no choice among proposals: give a stance on it')
})

test('a cast folds as its entry names it, its marks as their commitment on a secret choice', async () => {
  const m = await choice('approval')
  await db.query(`SELECT motion_proposal.fold_cast($1)`, [{ n: 1, date: '2026-11-04', payload: { motion: m, member: at(3), marks: { 'p-8': 1 }, receipt: 9001 } }])
  await db.query(`SELECT motion_proposal.fold_cast($1)`, [{ n: 2, date: '2026-11-04', payload: { motion: m, member: at(4), marks: { $commit: '00'.repeat(32) }, receipt: 9002 } }])
  const { rows } = await db.query(`SELECT receipt::integer, member, marks, to_char(at, 'YYYY-MM-DD') AS at FROM motion_proposal.ballot WHERE receipt IN (9001, 9002) ORDER BY receipt`)
  assert.deepEqual(rows, [
    { receipt: 9001, member: at(3), marks: '{"p-8": 1}', at: '2026-11-04' },
    { receipt: 9002, member: at(4), marks: 'redacted', at: '2026-11-04' },
  ])
})


test('instant-runoff and Schulze choose differently on the same rankings', async () => {
  const irv = await choice('instant-runoff')
  await cast(irv, ranks)
  assert.deepEqual(await rounds(irv), [
    '1 keep 0', '1 p-7 4', '1 p-8 2', '1 p-9 3',
    '2 p-7 4', '2 p-8 2', '2 p-9 3',
    '3 p-7 6', '3 p-9 3',
  ])
  assert.equal(await adopted(irv), 'p-7')

  const s = await choice('schulze')
  await cast(s, ranks)
  assert.deepEqual(await rounds(s), ['1 keep -3', '1 p-7 -1', '1 p-8 0', '1 p-9 -2'])
  assert.equal(await adopted(s), 'p-8', 'p-8 beats p-7 five to four and p-9 six to three')
  const pairs = await db.query(`SELECT a, b, n FROM motion_proposal.pairs($1) WHERE a IN ('p-7', 'p-8') AND b IN ('p-7', 'p-8') ORDER BY a`, [s])
  assert.deepEqual(pairs.rows, [{ a: 'p-7', b: 'p-8', n: 4 }, { a: 'p-8', b: 'p-7', n: 5 }])

  const flaw = await db.query<{ r: string }>(`SELECT motion_proposal.ballot_flaw($1, '{"p-7": 1, "p-8": 1}') AS r`, [s])
  assert.equal(flaw.rows[0].r, 'rank 1 is given twice: give each option a rank of its own')
})

test('majority judgment chooses the highest median grade, and a tie is broken by taking that grade from each', async () => {
  const m = await choice('majority-judgment')
  await cast(m, [...times(4, { 'p-7': 5, 'p-8': 3 }), ...times(3, { 'p-7': 1, 'p-8': 3, 'p-9': 5 }), ...times(2, { 'p-7': 2, 'p-8': 4, 'p-9': 1 })])
  assert.deepEqual(await rounds(m), ['1 keep 0', '1 p-7 2', '1 p-8 3', '1 p-9 1'])
  assert.equal(await adopted(m), 'p-8')

  const t = await choice('majority-judgment')
  await cast(t, [{ 'p-7': 4, 'p-8': 5 }, { 'p-7': 3, 'p-8': 3 }, { 'p-7': 1 }])
  assert.deepEqual(await rounds(t), ['1 keep 0', '1 p-7 3', '1 p-8 3', '1 p-9 0', '2 p-7 1', '2 p-8 0'])
  assert.equal(await adopted(t), 'p-7')

  const all = await choice('majority-judgment')
  await cast(all, [{ 'p-7': 3, 'p-8': 3 }])
  assert.deepEqual(await outcome(all), { chosen: null, tied: ['p-7', 'p-8'] }, 'their grades run out tied')
})

test('quadratic counts each option\'s votes, and a ballot costing more than its voice credits is refused', async () => {
  const m = await choice('quadratic')
  await cast(m, [...times(4, { 'p-7': 3, 'p-8': 2 }), ...times(3, { 'p-9': 4 }), ...times(2, { 'p-8': 4 })])
  assert.deepEqual(await rounds(m), ['1 keep 0', '1 p-7 12', '1 p-8 16', '1 p-9 12'])
  assert.equal(await adopted(m), 'p-8')
  assert.equal(await guard('motion_proposal.spends', { receipt }), null)
  await cast(m, [{ 'p-7': 10, 'p-8': 1 }])
  assert.equal(await guard('motion_proposal.spends', { receipt }), `these votes cost 101 voice credits, and each member has 100 on ${m}: give fewer votes`)
  const votes = await db.query<{ r: string }>(`SELECT motion_proposal.ballot_flaw($1, '{"p-7": -1}') AS r`, [m])
  assert.equal(votes.rows[0].r, 'quadratic votes are given for an option, 0 or more, not -1')
})

test('a ranked, a graded and a quadratic cast fold as their entries name them', async () => {
  let n = 10
  for (const [method, marks] of [['schulze', { 'p-8': 1, 'p-7': 2 }], ['majority-judgment', { 'p-7': 4 }], ['quadratic', { 'p-9': 3 }]] as const) {
    const m = await choice(method)
    await db.query(`SELECT motion_proposal.fold_cast($1)`, [{ n: ++n, date: '2026-11-05', payload: { motion: m, member: at(5), marks, receipt: 9000 + n } }])
    const { rows } = await db.query<{ marks: string }>(`SELECT marks FROM motion_proposal.ballot WHERE receipt = $1`, [9000 + n])
    assert.deepEqual(JSON.parse(rows[0].marks), marks)
  }
})

test('a choice policy marks one method, quadratic with its credits, is copied into the choices it marks, and counts the circle\'s choices from the day it applies', async () => {
  const flaw = async (marked: object) => (await db.query<{ r: string | null }>('SELECT motion_proposal.choices_flaw($1) AS r', [marked])).rows[0].r
  assert.equal(await flaw({ choice_method: 'schulze' }), null)
  assert.equal(await flaw({ choice_method: 'quadratic', choice_credits: '16' }), null)
  assert.equal(await flaw({ choice_method: 'lottery' }), 'lottery is no voting method: choose one of plurality, approval, score, star, instant-runoff, schulze, majority-judgment, quadratic')
  assert.equal(await flaw({ choice_methods: 'plurality, schulze' }), 'a choice policy marks choice_method and choice_credits, not choice_methods')
  assert.equal(await flaw({ choice_credits: '16' }), 'a choice policy marks choice_method, the one voting method its choices are counted by')
  assert.equal(await flaw({ choice_method: 'quadratic' }), 'a choice policy counting by quadratic marks choice_credits, the voice credits each member spends, a whole number')

  await db.query(`INSERT INTO circle.circle (id, name, purpose) VALUES ('web', 'Web', 'The site') ON CONFLICT DO NOTHING`)
  const counted = async (circle: string, day: string) => (await db.query<{ m: string }>('SELECT motion_proposal.method_on($1, $2) AS m', [circle, day])).rows[0].m
  assert.equal(await counted('web', '2026-11-03'), 'plurality', 'a circle with no choice policy counts by plurality')
  await db.query(
    `SELECT policy.adopt('web', 'rule', 'Choices are counted by {choice_method: quadratic}, each member spending {choice_credits: 25 | less is stricter}', NULL, 'm-2026-090', 1, '2026-11-03', NULL, NULL)`,
  )
  assert.equal((await db.query(`SELECT motion_proposal.choices_from('m-2026-090/1') AS r`)).rows[0].r, 'm-2026-090/1')
  assert.equal(await counted('web', '2026-11-03'), 'plurality', 'adopted on the day, it counts no choice proposed that day')
  assert.equal(await counted('web', '2026-11-04'), 'quadratic', 'from the next day')
  await db.query(`UPDATE policy.policy SET ends = '2026-11-10' WHERE id = 'm-2026-090/1'`)
  assert.equal(await counted('web', '2026-11-09'), 'quadratic')
  assert.equal(await counted('web', '2026-11-10'), 'plurality', 'an ended rule counts no choice')
  assert.equal(await guard('motion_proposal.copies', { policy: 'm-2026-090/1' }), null)

  // A choice of the circle's takes its method and its credits; it names none of its own.
  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES ('m-2026-491', 'web', $1, 'Ranked', 'majority', 'majority', '2026-11-04', '2026-11-16')`,
    [at(1)],
  )
  await db.query(`INSERT INTO motion.action (motion, n, kind, args) VALUES ('m-2026-491', 1, 'choice', '{}')`)
  assert.deepEqual((await db.query(`SELECT method, motion_proposal.credits(motion) AS credits FROM motion_proposal.choice WHERE motion = 'm-2026-491'`)).rows[0], { method: 'quadratic', credits: 25 })
  await db.query(`UPDATE motion.action SET args = '{"method": "schulze"}' WHERE motion = 'm-2026-491'`)
  assert.equal(
    await guard('motion_proposal.chooses', { motion: 'm-2026-491' }),
    'a choice is counted by its circle\'s voting method, quadratic in web on 2026-11-04: it names none of its own',
  )
})

test('a choice weighing fewer than two proposals takes no ballot, closes failed and adopts nothing', async () => {
  const one = await choice('plurality', 'consent', ['p-7'])
  assert.equal((await db.query<{ p: boolean }>('SELECT motion.passes($1) AS p', [one])).rows[0].p, false)
  assert.equal(await adopted(one), null)
})

test('a rule replaced or ended on the day a choice is proposed still counts that day\'s choices', async () => {
  await db.query(`INSERT INTO circle.circle (id, name, purpose) VALUES ('tools', 'Tools', 'The tools') ON CONFLICT DO NOTHING`)
  const counted = async (day: string) => (await db.query<{ m: string }>(`SELECT motion_proposal.method_on('tools', $1) AS m`, [day])).rows[0].m
  try {
    await db.query(`SELECT policy.adopt('tools', 'rule', 'Choices are counted by {choice_method: schulze}', NULL, 'm-2026-092', 1, '2026-11-03', NULL, NULL)`)
    await db.query(`SELECT motion_proposal.choices_from('m-2026-092/1')`)
    await db.query(`SET cella.clock = '2026-11-12'`)
    await db.query(`SELECT policy.adopt('tools', 'rule', 'Choices are counted by {choice_method: approval}', NULL, 'm-2026-093', 1, '2026-11-12', NULL, 'm-2026-092/1')`)
    await db.query(`SELECT motion_proposal.choices_from('m-2026-093/1')`)
    assert.equal(await counted('2026-11-12'), 'schulze', 'replaced on the day, the rule replaced counts that day\'s choices')
    assert.equal(await counted('2026-11-13'), 'approval')

    await db.query(`SET cella.clock = '2026-11-20'`)
    await db.query(
      `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline, closed, cutoff) VALUES ('m-2026-094', 'tools', $1, 'End it', 'consent', 'consent', '2026-11-06', '2026-11-20', '2026-11-20', 1)`,
      [at(1)],
    )
    await db.query(`SELECT policy.end('m-2026-093/1', 'm-2026-094', 1)`)
    assert.equal(await counted('2026-11-20'), 'approval', 'ended on the day, the rule counts that day\'s choices')
    assert.equal(await counted('2026-11-21'), 'plurality')
  } finally {
    await db.query(`SET cella.clock = '2026-11-03'`)
  }
})

test('a choice reads motion through its queries as its reader: one who reads none of the assembly\'s motions reads no choice, nor its options', async () => {
  const id = await choice('plurality')
  const choices = `SELECT motion, method FROM motion_proposal.choice WHERE motion = '${id}'`
  assert.deepEqual((await db.query(choices)).rows, [{ motion: id, method: 'plurality' }])
  assert.deepEqual(await readsAs('nobody@lanterne.example', choices), [])
  assert.deepEqual(await readsAs('nobody@lanterne.example', `SELECT option FROM motion_proposal.option WHERE motion = '${id}'`), [])
})
