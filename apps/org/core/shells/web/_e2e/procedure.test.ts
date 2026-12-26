// A procedure is a policy, end to end on a seeded Lanterne, through the
// handlers: the seven procedures it decides by are policies of the
// assembly, six adopted by its founding motion and the runoff assembly's
// by m-2026-029; a procedure policy whose quorum is not
// marked is refused at its proposal; the assembly adopts by consent a
// procedure of two thirds of the votes cast once half take part, its
// values copied into the procedure a motion is counted by; and, the
// assembly deciding by it, a motion of its text alone with six for and
// four against fails, one with seven for and three against passes,
// whatever procedure its proposal names; and coordination, a working
// circle, claims no built-in procedure, but makes one of its own name;
// no motion ends the consent policy the circles default to, nor replaces
// it with one that lapses by its until, and one with no until
// replacing it moves them to its successor, with no write to core's table.
// Run by `cella test e2e procedure`.

import { test as runTest } from 'node:test'
import { createStory } from './story.ts'
export const { before, after, test, story } = createStory()
import assert from 'node:assert/strict'
import pg from 'pg'
import * as motionApi from '@cella/org-motion/api'
import { close, propose } from '@cella/org-graft-membership-motion/api'
import { closed } from './closed.ts'
import { type Deps, single } from '@cella/org-db'
import { reader, sign } from './lanterne.ts'

// Motion's commands, each called with one item, answering its write's outcome.
const vote = single(motionApi.vote)

const su = new pg.Client()
let app: pg.Client

const at = (name: string) => `${name}@lanterne.example`
const camille = at('camille')
const assembly = ['camille', 'yusuf', 'hugo', 'malik', 'julien', 'amina', 'thomas', 'lea', 'chloe', 'sofia'].map(at)
const coordination = ['camille', 'yusuf', 'hugo', 'malik', 'julien'].map(at)
const statutory =
  "By the {label: statutory assembly}'s procedure, {procedure: statutory}, a motion is decided by a {method: majority} of {share: 2/3} of the votes cast, with a quorum of {quorum: 1/2} of those on its roll, by {ballot: open} ballot"

async function on(date: string) {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '${date}'`)
  await app?.end()
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
}

const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]
const one = async <R>(sql: string, values: unknown[] = []) => (await all<R>(sql, values))[0]
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : '')
const settled = <T>(out: { state: string; value?: T; reason?: string }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}
const passes = async (d: string) => (await one<{ p: boolean }>('SELECT motion.passes($1) AS p', [d])).p

before(async () => {
  await su.connect()
  await on('2026-11-07')
})

after(async () => {
  await app.end()
  await su.end()
})

test('Lanterne decides by seven procedures, each a policy of the assembly: six its founding motion adopted, and the runoff assembly\'s m-2026-029 adopted', async () => {
  assert.deepEqual(
    await all(
      `SELECT o.id, o.policy, r.circle, to_char(r.adopted, 'YYYY-MM-DD') AS adopted
       FROM motion.procedure o JOIN policy.policy r ON r.id = o.policy ORDER BY r.adopted, r.n`,
    ),
    [
      ...['consent', 'majority', 'two-thirds', 'election', 'ordinary', 'extraordinary'].map((id, i) => ({
        id,
        policy: `m-2021-001/${i + 1}`,
        circle: 'ag',
        adopted: '2021-03-01',
      })),
      { id: 'runoff', policy: 'm-2026-029/1', circle: 'ag', adopted: '2026-09-21' },
    ],
  )
  assert.equal((await one<{ n: string }>('SELECT count(*) AS n FROM motion.procedure WHERE policy IS NULL')).n, '0')
  // The extraordinary assembly's terms are the values its sentence marks.
  assert.deepEqual(
    await one(`SELECT label, method, share_num, share_den, quorum_num, quorum_den, ballot FROM motion.procedure WHERE id = 'extraordinary'`),
    { label: 'Extraordinary assembly', method: 'majority', share_num: 2, share_den: 3, quorum_num: 1, quorum_den: 2, ballot: 'open' },
  )
})

test('a procedure policy whose quorum is not marked is refused at its proposal', async () => {
  const unmarked = await propose(
    {
      circle: 'ag',
      title: 'The statutory assembly',
      procedure: 'consent',
      deadline: '2026-11-21',
      body: '',
      actions: [{ kind: 'policy', args: { kind: 'procedure', wording: 'By {procedure: statutory}, a motion is decided by a {method: majority} of {share: 2/3} of the votes cast' } }],
    },
    as(camille),
  )
  assert.match(reason(unmarked), /a procedure policy marks its quorum, as \{quorum: 1\/4\}/)
})

test('the assembly adopts the statutory procedure by consent, and its values make the procedure motions are counted by', async () => {
  const { motion } = settled(
    await propose(
      {
        circle: 'ag',
        title: 'The statutory assembly',
        procedure: 'consent',
        deadline: '2026-11-21',
        body: 'Amendments to the statutes need two thirds of the votes cast, once half the assembly takes part.',
        actions: [{ kind: 'policy', args: { kind: 'procedure', wording: statutory } }],
      },
      as(camille),
    ),
  )
  for (const member of assembly) {
    settled(await vote({ motion, member, stance: 'consent' }, as(member)))
  }
  await on('2026-11-21')
  const out = await closed(motion, as(camille))
  assert.deepEqual(out.map((d) => [d.op, d.state, d.reason ?? '']), [['motion:policy:adopt', 'settled', '']])
  assert.deepEqual(
    await one(`SELECT label, method, share_num, share_den, quorum_num, quorum_den, ballot, policy FROM motion.procedure WHERE id = 'statutory'`),
    { label: 'Statutory assembly', method: 'majority', share_num: 2, share_den: 3, quorum_num: 1, quorum_den: 2, ballot: 'open', policy: `${motion}/1` },
  )
  assert.deepEqual(await one(`SELECT kind, circle FROM policy.policy WHERE id = $1`, [`${motion}/1`]), { kind: 'procedure', circle: 'ag' })
})

test('put under it, six for and four against fails, seven for and three against passes', async () => {
  // The host stages the assembly's procedure, as only a superuser may: no
  // write sets one yet. A motion of its text alone acts under no mandate,
  // so its circle's procedure decides it.
  await su.query("SET cella.unbound = on; UPDATE circle.circle SET procedure = 'statutory' WHERE id = 'ag'")
  const put = async (title: string, fors: number) => {
    const { motion } = settled(
      await propose({ circle: 'ag', title, procedure: 'consent', deadline: '2026-12-05', body: '', actions: [] }, as(camille)),
    )
    assert.deepEqual(await one('SELECT method, procedure FROM motion.motion WHERE id = $1', [motion]), { method: 'majority', procedure: 'statutory' })
    for (const [i, member] of assembly.entries()) {
      settled(await vote({ motion, member, stance: i < fors ? 'for' : 'against' }, as(member)))
    }
    return motion
  }
  const six = await put('Amend the statutes: the work share paid in December', 6)
  const seven = await put('Amend the statutes: the seat moves to Bagnolet', 7)
  await on('2026-12-05')
  for (const motion of [six, seven]) {
    settled(await close({ motion }, as(camille)))
  }
  assert.equal(await passes(six), false, 'six in ten is short of two thirds')
  assert.equal(await passes(seven), true, 'seven in ten is two thirds and more')
  // The staged procedure goes back, so the log folds into the state the
  // scenario leaves.
  await su.query("SET cella.unbound = on; UPDATE circle.circle SET procedure = 'consent' WHERE id = 'ag'; RESET cella.unbound")
})

test('coordination claims no built-in procedure: its consent policy is refused at its proposal, and one of its own name is made by its own policy', async () => {
  const claim = await propose(
    {
      circle: 'coordination',
      title: 'Coordination decides by consent',
      procedure: 'consent',
      deadline: '2026-12-19',
      body: '',
      actions: [{ kind: 'policy', args: { kind: 'procedure', wording: 'By {procedure: consent}, a motion is decided by {method: consent}, with a quorum of {quorum: none}' } }],
    },
    as(camille),
  )
  assert.match(reason(claim), /consent is a procedure already, and its terms are fixed/)
  const { motion } = settled(
    await propose(
      {
        circle: 'coordination',
        title: 'Coordination decides by its own consent',
        procedure: 'consent',
        deadline: '2026-12-19',
        body: '',
        actions: [
          {
            kind: 'policy',
            args: { kind: 'procedure', wording: 'By {procedure: coordination-consent}, a motion is decided by {method: consent}, with a quorum of {quorum: 1/2}' },
          },
        ],
      },
      as(camille),
    ),
  )
  for (const member of coordination) {
    settled(await vote({ motion, member, stance: 'consent' }, as(member)))
  }
  await on('2026-12-19')
  const out = await closed(motion, as(camille))
  assert.deepEqual(out.map((d) => [d.op, d.state, d.reason ?? '']), [['motion:policy:adopt', 'settled', '']])
  assert.deepEqual(
    await one(`SELECT o.method, o.quorum_num, o.quorum_den, r.circle FROM motion.procedure o JOIN policy.policy r ON r.id = o.policy WHERE o.id = 'coordination-consent'`),
    { method: 'consent', quorum_num: 1, quorum_den: 2, circle: 'coordination' },
  )
})

test('no motion ends the consent policy circles default to, nor replaces it with one that lapses, and one replacing it moves them to its successor', async () => {
  const defaulting = (await all<{ id: string }>(`SELECT id FROM circle.circle WHERE procedure = 'consent' ORDER BY id`)).map((c) => c.id)
  assert.ok(defaulting.includes('coordination'), 'coordination defaults to consent')
  const ending = await propose(
    {
      circle: 'ag',
      title: 'Consent ends',
      procedure: 'consent',
      deadline: '2027-01-02',
      body: '',
      actions: [{ kind: 'end', args: { policy: 'm-2021-001/1' } }],
    },
    as(camille),
  )
  assert.equal(
    reason(ending),
    `m-2021-001/1 makes consent, by which ${defaulting.join(', ')} decide where no chain asks a procedure: a policy replacing m-2021-001/1 would pass, or one ending it once they decide by another`,
  )
  // Nor does one replace it with a policy that lapses: past its until, those circles would put no motion by default.
  const lapsing = await propose(
    {
      circle: 'ag',
      title: 'Consent needs a quorum, for a while',
      procedure: 'consent',
      deadline: '2027-01-02',
      body: '',
      actions: [
        {
          kind: 'policy',
          args: {
            kind: 'procedure',
            replaces: 'm-2021-001/1',
            until: '2027-06-01',
            wording: 'By {procedure: quorate-consent}, a motion is decided by {method: consent}, with a quorum of {quorum: 1/4}',
          },
        },
      ],
    },
    as(camille),
  )
  assert.equal(
    reason(lapsing),
    `m-2021-001/1 makes consent, by which ${defaulting.join(', ')} decide where no chain asks a procedure: a policy replacing it until 2027-06-01 would leave them none once it lapsed, and the same policy with no until would pass`,
  )
  const { motion } = settled(
    await propose(
      {
        circle: 'ag',
        title: 'Consent needs a quorum',
        procedure: 'consent',
        deadline: '2027-01-02',
        body: 'A motion decided by consent needs a quarter of its roll to take part.',
        actions: [
          {
            kind: 'policy',
            args: {
              kind: 'procedure',
              replaces: 'm-2021-001/1',
              wording: 'By {procedure: quorate-consent}, a motion is decided by {method: consent}, with a quorum of {quorum: 1/4}',
            },
          },
        ],
      },
      as(camille),
    ),
  )
  for (const member of assembly) {
    settled(await vote({ motion, member, stance: 'consent' }, as(member)))
  }
  await on('2027-01-02')
  const out = await closed(motion, as(camille))
  assert.deepEqual(out.map((d) => [d.op, d.state, d.reason ?? '']), [['motion:policy:adopt', 'settled', '']])
  // Core's table is unchanged; a motion of coordination's text alone is decided by the successor.
  assert.equal((await one<{ procedure: string }>(`SELECT procedure FROM circle.circle WHERE id = 'coordination'`)).procedure, 'consent')
  const put = settled(
    await propose({ circle: 'coordination', title: 'The rota moves to Tuesdays', procedure: 'consent', deadline: '2027-01-16', body: '', actions: [] }, as(camille)),
  )
  assert.deepEqual(await one('SELECT method, procedure FROM motion.motion WHERE id = $1', [put.motion]), { method: 'consent', procedure: 'quorate-consent' })
  // Its successor is ended by no motion either.
  const again = await propose(
    { circle: 'ag', title: 'Consent ends', procedure: 'consent', deadline: '2027-01-16', body: '', actions: [{ kind: 'end', args: { policy: `${motion}/1` } }] },
    as(camille),
  )
  assert.match(reason(again), new RegExp(`^${motion}/1 makes quorate-consent, by which ${defaulting.join(', ')} decide where no chain asks a procedure`))
})

test('the log verifies', async () => {
  assert.equal((await one<{ v: boolean }>('SELECT cella.verify_log() AS v')).v, true)
})

if (!process.env.CELLA_STORY) runTest('procedure story', async (t) => story((name, step) => t.test(name, step)))
