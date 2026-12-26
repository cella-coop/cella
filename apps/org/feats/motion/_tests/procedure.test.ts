// How a motion is taken, alone, on a database holding only the app's
// core and this feat: a procedure's method, share and quorum, the built-in
// ones, and a motion keeping the method of the procedure it names. Run by
// `cella test slice motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()

const rejects = async (sql: string, says: RegExp) => {
  await db.query('BEGIN')
  try {
    await assert.rejects(db.query(sql), says)
  } finally {
    await db.query('ROLLBACK')
  }
}

// The grantees a procedure's parties name here, in the transaction: the
// role `lead` and the circles `coordination` and `ag`, those not made yet.
const grantees = async () => {
  await db.query(`INSERT INTO circle.role (id, circle, name) SELECT 'lead', '*', 'Circle lead' WHERE NOT EXISTS (SELECT FROM circle.grantee g WHERE g.id = 'lead')`)
  await db.query(
    `INSERT INTO circle.circle (id, name) SELECT c, c FROM unnest('{coordination,ag}'::text[]) c WHERE NOT EXISTS (SELECT FROM circle.grantee g WHERE g.id = c)`,
  )
}

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

test('consent, majority and two thirds are built in', async () => {
  const { rows } = await db.query(
    `SELECT id, method, share_num, share_den, quorum_num FROM motion.procedure WHERE id IN ('consent', 'majority', 'two-thirds') ORDER BY id`,
  )
  assert.deepEqual(rows, [
    { id: 'consent', method: 'consent', share_num: null, share_den: null, quorum_num: 0 },
    { id: 'majority', method: 'majority', share_num: null, share_den: null, quorum_num: 0 },
    { id: 'two-thirds', method: 'majority', share_num: 2, share_den: 3, quorum_num: 0 },
  ])
})

test('a share is a majority’s, more than none and at most all; a quorum at most all', async () => {
  const add = (values: string) => `INSERT INTO motion.procedure (id, label, method, share_num, share_den, quorum_num, quorum_den) VALUES ${values}`
  await rejects(add(`('unanimous-consent', 'x', 'consent', 1, 1, 0, 1)`), /procedure_check/)
  await rejects(add(`('none', 'x', 'majority', 0, 3, 0, 1)`), /procedure_check/)
  await rejects(add(`('more', 'x', 'majority', 4, 3, 0, 1)`), /procedure_check/)
  await rejects(add(`('half', 'x', 'majority', 1, NULL, 0, 1)`), /procedure_check/)
  await rejects(add(`('crowd', 'x', 'majority', NULL, NULL, 3, 2)`), /procedure_check/)
  await rejects(add(`('Loud', 'x', 'majority', NULL, NULL, 0, 1)`), /procedure_id_check/)
})

test('a motion is taken by its procedure’s method, and the procedure is fixed once one is', async () => {
  await db.query(`INSERT INTO motion.procedure (id, label, method, share_num, share_den, quorum_num, quorum_den) VALUES ('statutes', 'Statutes', 'majority', 3, 4, 1, 2)`)
  await rejects(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES ('m-2026-090', 'ag', 'camille@lanterne.example', 'x', 'consent', 'statutes', '2026-10-24', '2026-11-07')`,
    /motion_procedure_method_fkey/,
  )
  await rejects(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES ('m-2026-090', 'ag', 'camille@lanterne.example', 'x', 'majority', 'nowhere', '2026-10-24', '2026-11-07')`,
    /motion_procedure_method_fkey/,
  )
  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES ('m-2026-091', 'ag', 'camille@lanterne.example', 'Amend the statutes', 'majority', 'statutes', '2026-10-24', '2026-11-07')`,
  )
  await rejects(`UPDATE motion.procedure SET share_num = 2 WHERE id = 'statutes'`, /motions are taken by statutes: its terms are fixed/)
  await rejects(`DELETE FROM motion.procedure WHERE id = 'statutes'`, /motions are taken by statutes: its terms are fixed/)
})

// A procedure policy's terms, as its legal wording marks them.
const twoThirds =
  'By the {label: statutory assembly}\'s procedure, {procedure: statutory}, a motion is decided by a {method: majority} of {share: 2/3} of the votes cast, with a quorum of {quorum: 1/2} of those on its roll, by {ballot: open} ballot'

const terms = async (legal: string) => (await db.query('SELECT * FROM motion.terms(motion.marked($1))', [legal])).rows[0]

test('a procedure policy\'s terms are the values its wording marks, a share written as a fraction, a percent or none, roles by id', async () => {
  assert.deepEqual(await terms(twoThirds), {
    id: 'statutory', label: 'Statutory assembly', method: 'majority', share_num: 2, share_den: 3, quorum_num: 1, quorum_den: 2, ballot: 'open', voters: null, veto: [], consult: null, ranked: 'ranked-pairs', flaw: null,
  })
  assert.deepEqual(await terms('By {procedure: open-floor}, {method: consent}, with {quorum: 25 %}'), {
    id: 'open-floor', label: 'Open floor', method: 'consent', share_num: null, share_den: null, quorum_num: 25, quorum_den: 100, ballot: 'open', voters: null, veto: [], consult: null, ranked: 'ranked-pairs', flaw: null,
  })
  assert.equal((await terms('By {procedure: open-floor}, {method: consent}, with {quorum: none}')).quorum_num, 0)
  // The roles that vote and those that may veto, by id, in order.
  const led = await terms('By {procedure: led}, a {method: majority}, with {quorum: none}, of {voters: secretary, member and lead}, which the {veto: lead} may veto')
  assert.deepEqual([led.voters, led.veto, led.flaw], [['lead', 'member', 'secretary'], ['lead'], null])
  // The circle it consults, by id.
  assert.equal((await terms('By {procedure: heard}, {method: consent}, with {quorum: none}, after consulting {consult: coordination}')).consult, 'coordination')
})

test('a procedure policy names itself, decides by consent or majority, marks its quorum, a share only for a majority, and nothing else', async () => {
  const flaw = async (legal: string, circle = 'ag') => (await db.query<{ f: string | null }>('SELECT motion.procedure_flaw(motion.marked($1), $2) AS f', [legal, circle])).rows[0].f
  assert.equal(await flaw(twoThirds), null)
  assert.match((await flaw('By {procedure: statutory}, a {method: majority} of {share: 2/3}')) ?? '', /marks its quorum, as \{quorum: 1\/4\}/)
  assert.match((await flaw('A {method: majority}, with {quorum: none}')) ?? '', /names its procedure/)
  assert.match((await flaw('By {procedure: Loud}, {method: majority}, with {quorum: none}')) ?? '', /Loud is no procedure's name/)
  assert.match((await flaw('By {procedure: shout}, {method: acclamation}, with {quorum: none}')) ?? '', /consent or majority, as \{method: majority\}, not acclamation/)
  assert.match((await flaw('By {procedure: crowd}, {method: majority}, with {quorum: 3/2}')) ?? '', /a quorum is a share of the roll, as 1\/4, 25 % or none, not 3\/2/)
  assert.match((await flaw('By {procedure: crowd}, {method: majority}, with {quorum: most}')) ?? '', /not most/)
  assert.match((await flaw('By {procedure: crowd}, {method: consent}, {share: 2/3}, with {quorum: none}')) ?? '', /a share is a majority's/)
  assert.match((await flaw('By {procedure: crowd}, {method: majority}, {share: 0/3}, with {quorum: none}')) ?? '', /more than none of the votes cast and at most all/)
  assert.match((await flaw('By {procedure: crowd}, {method: majority}, with {quorum: none}, by {ballot: show} of hands')) ?? '', /a ballot is open or secret, not show/)
  assert.match((await flaw('By {procedure: crowd}, {method: majority}, with {quorum: none}, {delegates: coordination}')) ?? '', /marks its procedure, label, method, share, quorum, ballot, voters, veto, consult and ranked, not delegates/)
  assert.match((await flaw('By {procedure: crowd}, {method: majority}, with {quorum: none}, by {voters: Circle Leads}')) ?? '', /names the roles that vote by id, as \{voters: lead, secretary\}, not Circle Leads/)
  assert.match((await flaw('By {procedure: crowd}, {method: majority}, with {quorum: none}, the {veto: , } may veto')) ?? '', /names the roles that may veto by id/)
  assert.match((await flaw('By {procedure: crowd}, {method: consent}, with {quorum: none}, after consulting {consult: Coordination}')) ?? '', /names the circle it consults by id, as \{consult: coordination\}, not Coordination/)
  // Each party is a grantee there is, of its kind: a role votes and vetoes, a circle is consulted.
  assert.match((await flaw('By {procedure: crowd}, {method: majority}, with {quorum: none}, the {veto: clerk} may veto')) ?? '', /no role clerk for a procedure's vetoes/)
  assert.match((await flaw('By {procedure: crowd}, {method: majority}, with {quorum: none}, by {voters: ag}')) ?? '', /ag is a circle, and a procedure's voters are roles/)
  await db.query('BEGIN')
  try {
    await grantees()
    assert.match((await flaw('By {procedure: crowd}, {method: consent}, with {quorum: none}, after consulting {consult: lead}')) ?? '', /lead is a role, and a procedure consults a circle/)
  } finally {
    await db.query('ROLLBACK')
  }
  assert.match((await flaw('By {procedure: crowd}, {method: consent}, with {quorum: none}, after consulting {consult: nowhere}')) ?? '', /no circle nowhere for a procedure to consult/)
  assert.match((await flaw('By {procedure: crowd}, {method: majority}, with {quorum: none}, by {voters: participant}')) ?? '', /no role participant for a procedure's voters/, 'no role stands for every seat: a procedure naming no voters calls them all')
  // A name taken: a built-in one only on its own terms, and none a policy made.
  assert.equal(await flaw('By {procedure: two-thirds}, a {method: majority} of {share: 2/3}, with {quorum: none}'), null)
  assert.match((await flaw('By {procedure: two-thirds}, a {method: majority} of {share: 2/3}, with {quorum: 1/2}')) ?? '', /two-thirds is a procedure already, and its terms are fixed/)
  // A built-in one is the assembly's to adopt: a working circle's policy names a procedure of its own.
  assert.match(
    (await flaw('By {procedure: consent}, {method: consent}, with {quorum: none}', 'coordination')) ?? '',
    /consent is a built-in procedure, the assembly's to adopt: a policy of coordination makes a procedure of its own by a name no procedure has/,
  )
  assert.equal(await flaw('By {procedure: coordination-consent}, {method: consent}, with {quorum: none}', 'coordination'), null)
})

test('adopting a procedure policy makes its procedure, or names the built-in one it repeats; one ended puts no motion', async () => {
  const adopt = (legal: string, n: number, replaces: string | null = null) =>
    db.query(`SELECT policy.adopt('ag', 'procedure', $1, NULL, 'm-2026-092', $2, '2026-11-21', NULL, $3) AS id`, [legal, n, replaces])
  await db.query('BEGIN')
  try {
    await db.query(`SET LOCAL cella.clock = '2026-11-21'`)
    await adopt(twoThirds, 1)
    assert.equal((await db.query<{ p: string }>(`SELECT motion.procedure_from('m-2026-092/1') AS p`)).rows[0].p, 'statutory')
    assert.deepEqual(
      (await db.query(`SELECT id, label, method, share_num, share_den, quorum_num, quorum_den, ballot, policy FROM motion.procedure WHERE id = 'statutory'`)).rows,
      [{ id: 'statutory', label: 'Statutory assembly', method: 'majority', share_num: 2, share_den: 3, quorum_num: 1, quorum_den: 2, ballot: 'open', policy: 'm-2026-092/1' }],
    )
    // Its parties are copied as grantees, each by its kind; one naming no grantee is refused, saying which.
    await grantees()
    await adopt('By {procedure: led}, a {method: majority}, with {quorum: none}, the {veto: lead} may veto, once {consult: coordination} is heard', 3)
    assert.equal((await db.query<{ p: string }>(`SELECT motion.procedure_from('m-2026-092/3') AS p`)).rows[0].p, 'led')
    assert.deepEqual((await db.query<{ p: string[] }>(`SELECT motion.parties('led') AS p`)).rows[0].p, ['consulted coordination', 'vetoes lead'])
    assert.equal((await db.query<{ c: string }>(`SELECT motion.consults('led') AS c`)).rows[0].c, 'coordination')
    await adopt('By {procedure: clerked}, a {method: majority}, with {quorum: none}, the {veto: clerk} may veto', 4)
    await db.query('SAVEPOINT clerked')
    await assert.rejects(db.query(`SELECT motion.procedure_from('m-2026-092/4')`), /no role clerk for a procedure's vetoes/)
    await db.query('ROLLBACK TO SAVEPOINT clerked')
    // A working circle's policy claims no built-in procedure: its adoption is refused, saying whose it is.
    await db.query(`SELECT policy.adopt('coordination', 'procedure', $1, NULL, 'm-2026-092', 5, '2026-11-21', NULL, NULL)`, [
      'By {procedure: consent}, {method: consent}, with a quorum of {quorum: none}',
    ])
    await db.query('SAVEPOINT working')
    await assert.rejects(db.query(`SELECT motion.procedure_from('m-2026-092/5')`), /consent is a built-in procedure, the assembly's to adopt/)
    await db.query('ROLLBACK TO SAVEPOINT working')
    // A built-in procedure, already counted by, comes to name its policy, its terms unchanged.
    await db.query(
      `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES ('m-2026-093', 'ag', 'camille@lanterne.example', 'x', 'consent', 'consent', '2026-11-21', '2026-12-05')`,
    )
    await adopt('By {procedure: consent}, {method: consent}, with a quorum of {quorum: none}', 2)
    await db.query(`SELECT motion.procedure_from('m-2026-092/2')`)
    assert.equal((await db.query(`SELECT policy FROM motion.procedure WHERE id = 'consent'`)).rows[0].policy, 'm-2026-092/2')
    await assert.rejects(db.query(`UPDATE motion.procedure SET policy = NULL WHERE id = 'consent'`), /motions are taken by consent: its terms are fixed/)
  } finally {
    await db.query('ROLLBACK')
  }

  await db.query('BEGIN')
  try {
    await db.query(`SET LOCAL cella.clock = '2026-12-01'`)
    await adopt(twoThirds, 1)
    await db.query(`SELECT motion.procedure_from('m-2026-092/1')`)
    // Taken again, the name refuses the copy.
    await adopt(twoThirds.replace('2/3', '3/4'), 2)
    await assert.rejects(db.query(`SELECT motion.procedure_from('m-2026-092/2')`), /statutory is a procedure already/)
  } finally {
    await db.query('ROLLBACK')
  }

  const decides = async (clock: string) => {
    await db.query('BEGIN')
    try {
      await db.query(`SELECT set_config('cella.clock', $1, true)`, [clock])
      await adopt(twoThirds, 1)
      await db.query(`SELECT motion.procedure_from('m-2026-092/1')`)
      await adopt(twoThirds.replace('statutory}', 'amendments}'), 2, 'm-2026-092/1')
      await db.query(`SELECT motion.procedure_from('m-2026-092/2')`)
      await db.query(
        `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES ('m-2026-094', 'ag', 'camille@lanterne.example', 'x', 'majority', 'statutory', $1, '2026-12-31')`,
        [clock],
      )
      return (await db.query<{ r: string | null }>(`SELECT motion.decides_by('{"motion": "m-2026-094"}') AS r`)).rows[0].r
    } finally {
      await db.query('ROLLBACK')
    }
  }
  assert.match((await decides('2026-11-21')) ?? '', /procedure statutory is in no policy in force on 2026-11-21\. Put it to a procedure in force today\./)
})

test('a circle defaulting to a procedure whose policy was replaced decides by its successor, and no motion ends the one it defaults to', async () => {
  const adopt = (legal: string, n: number, applies: string, replaces: string | null = null) =>
    db.query(`SELECT policy.adopt('ag', 'procedure', $1, NULL, 'm-2026-092', $2, $3, NULL, $4) AS id`, [legal, n, applies, replaces])
  const one = async <R>(sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0] as R
  await db.query('BEGIN')
  try {
    await db.query(`SET LOCAL cella.clock = '2026-11-21'`)
    await grantees()
    await adopt(twoThirds, 1, '2026-11-21')
    await db.query(`SELECT motion.procedure_from('m-2026-092/1')`)
    await db.query(`SET LOCAL cella.unbound = on`)
    await db.query(`UPDATE circle.circle SET procedure = 'statutory' WHERE id IN ('ag', 'coordination')`)
    await adopt(twoThirds.replace('statutory}', 'amendments}'), 2, '2026-12-01', 'm-2026-092/1')
    await db.query(`SELECT motion.procedure_from('m-2026-092/2')`)
    const defaults = async (day: string) =>
      (await one<{ d: string; r: string }>(`SELECT motion.defaults_to('ag', $1) AS d, motion.required('ag', '[]', $1) AS r`, [day]))
    // Until its replacement applies, the circle decides by its own; from then, by the one replacing it.
    assert.deepEqual(await defaults('2026-11-30'), { d: 'statutory', r: 'statutory' })
    assert.deepEqual(await defaults('2026-12-01'), { d: 'amendments', r: 'amendments' })
    const flaw = async (ref: string, day: string) => (await one<{ f: string | null }>(`SELECT motion.default_flaw($1, $2) AS f`, [ref, day])).f
    // The policy making the procedure both circles default to is ended by no motion, saying which and what would pass.
    assert.equal(
      await flaw('m-2026-092/2', '2026-12-01'),
      'm-2026-092/2 makes amendments, by which ag, coordination decide where no chain asks a procedure: a policy replacing m-2026-092/2 would pass, or one ending it once they decide by another',
    )
    // The one it replaced makes a procedure no circle defaults to any longer.
    assert.equal(await flaw('m-2026-092/1', '2026-12-01'), null)
    await db.query(`UPDATE circle.circle SET procedure = 'consent' WHERE id = 'coordination'`)
    // A circle deciding by another procedure is not moved.
    assert.equal((await one<{ d: string }>(`SELECT motion.defaults_to('coordination', '2026-12-01') AS d`)).d, 'consent')
    assert.match((await flaw('m-2026-092/2', '2026-12-01')) ?? '', /by which ag decides where no chain asks a procedure: .* once it decides by another$/)
    // The end's own guard reads the same on the verdict date, before the replacement applies.
    assert.match(
      (await one<{ f: string | null }>(`SELECT motion.leaves_default('{"policy": "m-2026-092/1"}') AS f`)).f ?? '',
      /m-2026-092\/1 makes statutory, by which ag decides/,
    )
    // Nor is the policy ag defaults to replaced by one with an until: past it, ag would decide by a lapsed procedure.
    const lapse = async (ref: string, day: string, until: string) =>
      (await one<{ f: string | null }>(`SELECT motion.default_flaw($1, $2, $3) AS f`, [ref, day, until])).f
    assert.equal(
      await lapse('m-2026-092/2', '2026-12-05', '2027-01-01'),
      'm-2026-092/2 makes amendments, by which ag decides where no chain asks a procedure: a policy replacing it until 2027-01-01 would leave it none once it lapsed, and the same policy with no until would pass',
    )
    // Adopted all the same, its own guard refuses it, following ag down to it.
    await db.query(
      `SELECT policy.adopt('ag', 'procedure', $1, NULL, 'm-2026-092', 3, '2026-12-05', '2027-01-01', 'm-2026-092/2') AS id`,
      [twoThirds.replace('statutory}', 'interim}')],
    )
    await db.query(`SELECT motion.procedure_from('m-2026-092/3')`)
    assert.match(
      (await one<{ f: string | null }>(`SELECT motion.keeps_default('{"policy": "m-2026-092/3"}') AS f`)).f ?? '',
      /^m-2026-092\/2 makes amendments, by which ag decides where no chain asks a procedure: a policy replacing it until 2027-01-01/,
    )
    assert.equal((await one<{ f: string | null }>(`SELECT motion.keeps_default('{"policy": "m-2026-092/2"}') AS f`)).f, null)
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a procedure is as strict as another when whatever passes by it passes by the other', async () => {
  await db.query('BEGIN')
  try {
    await db.query(
      `INSERT INTO motion.procedure (id, label, method, share_num, share_den, quorum_num, quorum_den) VALUES
         ('ordinary', 'Ordinary', 'majority', NULL, NULL, 1, 4),
         ('extraordinary', 'Extraordinary', 'majority', 2, 3, 1, 2),
         ('half', 'Half', 'majority', 1, 2, 1, 2),
         ('leads', 'Leads', 'majority', 2, 3, 1, 2),
         ('vetoed', 'Vetoed', 'majority', 2, 3, 1, 2),
         ('quorate-consent', 'Quorate consent', 'consent', NULL, NULL, 1, 2)`,
    )
    await db.query(`INSERT INTO motion.procedure (id, label, method) VALUES ('heard', 'Heard', 'consent'), ('elsewhere', 'Elsewhere', 'consent')`)
    await db.query(`INSERT INTO motion.procedure (id, label, method, share_num, share_den, quorum_num, quorum_den, ranked) VALUES ('runoff', 'Runoff', 'majority', 2, 3, 1, 2, 'instant-runoff')`)
    await grantees()
    await db.query(
      `INSERT INTO motion.party (procedure, kind, grantee) VALUES
         ('leads', 'votes', 'lead'), ('vetoed', 'vetoes', 'lead'), ('heard', 'consulted', 'coordination'), ('elsewhere', 'consulted', 'ag')`,
    )
    const strict = async (a: string, b: string) =>
      (await db.query<{ s: boolean }>('SELECT motion.as_strict($1, $2) AS s', [a, b])).rows[0].s
    const pairs: [string, string, boolean][] = [
      ['extraordinary', 'extraordinary', true],
      ['extraordinary', 'ordinary', true],
      ['ordinary', 'extraordinary', false],
      ['two-thirds', 'majority', true],
      ['majority', 'two-thirds', false],
      // More for than against is stricter than half the votes cast, which a tie meets.
      ['ordinary', 'half', false],
      ['half', 'ordinary', false],
      ['extraordinary', 'half', true],
      // A roll of other seats counts other stances.
      ['leads', 'ordinary', false],
      ['vetoed', 'extraordinary', true],
      ['extraordinary', 'vetoed', false],
      // Consent and a majority count different stances.
      ['quorate-consent', 'consent', true],
      ['consent', 'quorate-consent', false],
      ['consent', 'majority', false],
      ['majority', 'consent', false],
      ['nowhere', 'majority', false],
      // A procedure consulting a circle is as strict as one consulting none, never one consulting another.
      ['heard', 'consent', true],
      ['consent', 'heard', false],
      ['heard', 'elsewhere', false],
      // Instant runoff can eliminate early the option a majority prefers, so it is less strict than Ranked Pairs.
      ['runoff', 'extraordinary', false],
      ['extraordinary', 'runoff', true],
      ['runoff', 'runoff', true],
    ]
    for (const [a, b, s] of pairs) {
      assert.equal(await strict(a, b), s, `${a} as strict as ${b}`)
    }
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a procedure counts options by Ranked Pairs unless it marks instant runoff, and marks no other method', async () => {
  assert.equal((await terms('By {procedure: runoff}, a {method: majority}, with {quorum: none}, its options by {ranked: instant-runoff}')).ranked, 'instant-runoff')
  assert.equal((await terms('By {procedure: pairs}, a {method: majority}, with {quorum: none}')).ranked, 'ranked-pairs')
  assert.equal(
    (await terms('By {procedure: borda}, a {method: majority}, with {quorum: none}, its options by {ranked: borda}')).flaw,
    'a procedure counts options by ranked-pairs or instant-runoff, as {ranked: instant-runoff}, not borda',
  )
  const { rows } = await db.query(`SELECT DISTINCT ranked FROM motion.procedure WHERE policy IS NULL`)
  assert.deepEqual(rows, [{ ranked: 'ranked-pairs' }], 'every built-in procedure counts by Ranked Pairs')
})

test('a protected policy is decided among options by Ranked Pairs alone', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`SET LOCAL cella.clock = '2026-11-21'`)
    await db.query(`INSERT INTO motion.procedure (id, label, method, quorum_num, quorum_den, ranked) VALUES ('runoff', 'Runoff', 'majority', 0, 1, 'instant-runoff')`)
    const wording = 'Refused clients are named in the internal rules'
    await db.query(
      `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES
         ('m-2026-401', 'ag', 'camille@lanterne.example', 'The rule', 'majority', 'majority', '2026-11-07', '2026-11-21'),
         ('m-2026-402', 'ag', 'camille@lanterne.example', 'Another rule', 'majority', 'majority', '2026-11-07', '2026-11-21'),
         ('m-2026-403', 'ag', 'camille@lanterne.example', 'Which rule', 'majority', 'runoff', '2026-11-07', '2026-11-21')`,
    )
    await db.query(`INSERT INTO motion.action (motion, n, kind, args) VALUES ('m-2026-401', 1, 'policy', $1), ('m-2026-402', 1, 'policy', $1)`, [{ kind: 'rule', wording }])
    const by = (await db.query<{ id: string }>(`SELECT policy.adopt('ag', 'rule', $1, NULL, 'm-2026-401', 1, '2026-11-21', NULL, NULL, 'majority') AS id`, [wording])).rows[0].id
    const itself = (await db.query<{ id: string }>(`SELECT policy.adopt('ag', 'rule', $1, NULL, 'm-2026-402', 1, '2026-11-21', NULL, NULL, 'runoff') AS id`, [wording])).rows[0].id
    const flaw = async (ref: string) => (await db.query<{ f: string | null }>(`SELECT motion.protection_flaw($1, 'm-2026-403') AS f`, [ref])).rows[0].f
    await db.query(`INSERT INTO motion.option (motion, n, proposer, text) VALUES ('m-2026-403', 1, 'camille@lanterne.example', 'One way')`)
    assert.equal(await flaw(itself), null, 'one option is decided by its procedure\'s stances, as any motion is')
    assert.equal(
      await flaw(by),
      `${by} is protected: only a motion decided by majority, or by a stricter procedure, replaces or ends it, and m-2026-403 is decided by runoff`,
    )
    await db.query(`INSERT INTO motion.option (motion, n, proposer, text) VALUES ('m-2026-403', 2, 'camille@lanterne.example', 'Another way')`)
    assert.equal(
      await flaw(itself),
      `${itself} is protected, and m-2026-403 weighs 2 options by runoff, which counts them by instant runoff: a protected policy is decided among options by Ranked Pairs alone, and a procedure counting by Ranked Pairs would allow it`,
    )
  } finally {
    await db.query('ROLLBACK')
  }
})
