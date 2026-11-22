// Choices among proposals, on a database holding the app's core, the
// motion and proposal feats and this graft: a ballot is refused where its
// method does not take it, each reason saying what would fix it; a
// ballot gives For where it puts a proposal above keeping things as they
// are, Against where it puts none there; each method counts as the doc's
// examples do, Lanterne's nine ballots on the year's surplus; a tie
// adopts nothing, nor does a proposal chosen that loses head to head to
// keeping things as they are; and a cast folds as its entry names it.
// Run by `cella test slice motion-proposal`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const at = (n: number) => `member${n}@lanterne.example`
const guard = async (fn: string, payload: object) => (await db.query<{ r: string | null }>(`SELECT ${fn}($1) AS r`, [payload])).rows[0].r
let receipt = 5000
let number = 400

// A choice by `method`, put to `procedure`, weighing p-7, p-8 and p-9 at
// their first revision, nine members on its roll; returns its id.
async function choice(method: string, procedure = 'majority', weighs = ['p-7', 'p-8', 'p-9']): Promise<string> {
  const id = `m-2026-${++number}`
  const consent = procedure === 'consent'
  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES ($1, 'ag', $2, 'The surplus', $3, $4, '2026-11-02', '2026-11-16')`,
    [id, at(1), consent ? 'consent' : 'majority', procedure],
  )
  await db.query(`INSERT INTO motion.action (motion, n, kind, args) VALUES ($1, 1, 'choice', $2)`, [id, { method }])
  for (const p of weighs) {
    await db.query(`INSERT INTO motion_proposal.consideration (circle, motion, proposal, revision, considered) VALUES ('ag', $1, $2, 1, '2026-11-02')`, [id, p])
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

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-11-03'`)
  for (let n = 1; n <= 9; n++) {
    await db.query('INSERT INTO person.person (circle, address, name) VALUES (\'ag\', $1, $2)', [at(n), `Member ${n}`])
  }
  // The assembly's choice policy: every method, a hundred voice credits each.
  await db.query(`INSERT INTO motion_proposal.choices (circle, policy, "from", methods, "default", credits, adopted) VALUES ('ag', 'm-2026-001/1', '2026-01-01', $1, 'instant-runoff', 100, '2026-01-01')`, [
    ['plurality', 'approval', 'score', 'star', 'instant-runoff', 'schulze', 'majority-judgment', 'quadratic'],
  ])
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
  assert.deepEqual(await outcome(t), { chosen: null, tied: ['p-7', 'p-8', 'p-9'] }, 'second place tied leaves three for the runoff\'s two places')
})

test('a ballot gives For where it puts a proposal above keeping things as they are, and Against where it puts none there', async () => {
  const m = await choice('score')
  const stance = async (marks: object) => (await db.query<{ s: string }>('SELECT motion_proposal.stance($1, $2) AS s', [m, marks])).rows[0].s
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
  assert.equal(await guard('motion_proposal.casts', { motion: m, member: 'nobody@lanterne.example', marks: {} }), `nobody@lanterne.example is not on the roll of ${m}`)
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
})

test('a motion carries one choice, never beside an adoption, by a method a choice takes, never put to consent', async () => {
  const c = await choice('plurality', 'consent')
  assert.equal(
    await guard('motion_proposal.chooses', { motion: c }),
    'a choice among proposals is decided by ballot, and consent decides by consent, which takes none: a majority procedure would take it',
  )
  const u = await choice('lottery')
  assert.match((await guard('motion_proposal.chooses', { motion: u }))!, /^no voting method lottery: choose one of plurality, approval, score, star/)
  const b = await choice('plurality')
  await db.query(`INSERT INTO motion.action (motion, n, kind, args) VALUES ($1, 2, 'proposal', '{"revision": "p-7@1"}')`, [b])
  assert.equal(
    await guard('motion_proposal.chooses', { motion: b }),
    `${b} adopts a proposal and chooses among proposals: a choice weighs every proposal, the one it would adopt too`,
  )
  assert.equal(await guard('motion_proposal.chooses', { motion: await choice('approval') }), null)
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

// The same nine, ranking: four p-7, p-8, p-9; three p-9, p-8, p-7; two
// p-8, p-7, p-9; none ranking keeping things as they are.
const ranks = [...times(4, { 'p-7': 1, 'p-8': 2, 'p-9': 3 }), ...times(3, { 'p-9': 1, 'p-8': 2, 'p-7': 3 }), ...times(2, { 'p-8': 1, 'p-7': 2, 'p-9': 3 })]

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

test('a choice policy is copied into the choices it marks, refused where they make none, and holds a choice to the methods it allows', async () => {
  const flaw = async (marked: object) => (await db.query<{ r: string | null }>('SELECT motion_proposal.choices_flaw($1) AS r', [marked])).rows[0].r
  assert.equal(await flaw({ choice_methods: 'plurality, schulze', choice_default: 'schulze' }), null)
  assert.equal(await flaw({ choice_methods: 'plurality, lottery', choice_default: 'plurality' }), 'lottery is no voting method: choose among plurality, approval, score, star, instant-runoff, schulze, majority-judgment, quadratic')
  assert.equal(await flaw({ choice_methods: 'plurality', choice_default: 'schulze' }), 'choice_default is one of the methods it allows, plurality, not schulze')
  assert.equal(await flaw({ choice_methods: 'quadratic', choice_default: 'quadratic' }), 'a choice policy allowing quadratic marks choice_credits, the voice credits each member spends, a whole number')

  await db.query(`INSERT INTO circle.circle (id, name, purpose) VALUES ('web', 'Web', 'The site') ON CONFLICT DO NOTHING`)
  const allowed = async (circle: string, day: string) => (await db.query('SELECT * FROM motion_proposal.allowed($1, $2)', [circle, day])).rows[0]
  assert.deepEqual(await allowed('web', '2026-11-03'), { methods: ['plurality'], default: 'plurality', credits: null }, 'a circle with no choice policy takes plurality alone')
  await db.query(
    `SELECT policy.adopt('web', 'rule', 'Choices take {choice_methods: plurality, approval, quadratic}, by {choice_default: approval}, each member spending {choice_credits: 25 | less is stricter}', NULL, 'm-2026-090', 1, '2026-11-03', NULL, NULL)`,
  )
  assert.equal((await db.query(`SELECT motion_proposal.choices_from('m-2026-090/1') AS r`)).rows[0].r, 'm-2026-090/1')
  assert.deepEqual(await allowed('web', '2026-11-03'), { methods: ['plurality', 'approval', 'quadratic'], default: 'approval', credits: 25 })
  assert.equal(await guard('motion_proposal.copies', { policy: 'm-2026-090/1' }), null)

  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES ('m-2026-491', 'web', $1, 'Ranked', 'majority', 'majority', '2026-11-03', '2026-11-16')`,
    [at(1)],
  )
  await db.query(`INSERT INTO motion.action (motion, n, kind, args) VALUES ('m-2026-491', 1, 'choice', '{"method": "schulze"}')`)
  assert.equal(await guard('motion_proposal.allows', { motion: 'm-2026-491' }), 'schulze is not a method web\'s choices take on 2026-11-03: choose one of plurality, approval, quadratic')
  assert.equal(await guard('motion_proposal.allows', { motion: await choice('schulze') }), null, 'the assembly allows every method')
})
