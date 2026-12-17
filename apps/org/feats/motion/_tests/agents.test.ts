// An agent's vote and its motion-cited action, bounded by its operator,
// on a database holding the app's core and this feat: neither is in
// `cella.power`, so `motion.unoperated` judges what core's
// `circle_person.acting` judges of an op with a power, an operator giving
// a stance's `vote` only where it votes on the motion itself, and a cited
// action's power only where it answers in the motion's circle; its
// guard, `motion.operated`, attaches to the vote, to every stance
// registered and to every cited action, beside core's agent check,
// `circle_person.human`, which refuses an entry naming no operator or
// another on each. Run by `cella test slice motion`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const day = '2031-03-10'
const ana = 'ana@operated' // on the motion's roll, seated in opc
const bea = 'bea@operated' // seated nowhere
const own = 'own@operated' // operated by Ana
const far = 'far@operated' // operated by Bea
const voter = 'voter@operated' // operated by opc's voter role
const other = 'other@operated' // operated by opw's role
const keeper = 'keeper@operated' // operated by opc
const stray = 'stray@operated' // operated by opw
const orphan = 'orphan@operated' // operated by no one
const vote = 'motion:motion:vote'
const adopt = 'motion:policy:adopt'

const unoperated = async (actor: string, op: string, motion = 'm-2031-001') =>
  (await db.query<{ r: string | null }>('SELECT motion.unoperated($1, $2, $3, $4) AS r', [actor, op, motion, day])).rows[0].r

before(async () => {
  await db.connect()
  // The slice's tests share one database: what this one makes, it undoes.
  await db.query('BEGIN')
  for (const id of ['opc', 'opw']) {
    await db.query('INSERT INTO circle.circle (id, name) VALUES ($1, $1)', [id])
  }
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('op-voter', 'opc', 'Voter'), ('op-other', 'opw', 'Other')`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Ana'), ($2, 'Bea')`, [ana, bea])
  for (const [address, name] of [[own, 'Own'], [far, 'Far'], [voter, 'Voter'], [other, 'Other'], [keeper, 'Keeper'], [stray, 'Stray'], [orphan, 'Orphan']]) {
    await db.query(`INSERT INTO person.person (address, kind, name) VALUES ($1, 'agent', $2)`, [address, name])
  }
  await db.query(`INSERT INTO circle.tenure (circle, holder, role, since) VALUES ('opc', $1, 'op-voter', '2030-01-01')`, [ana])
  await db.query(
    `INSERT INTO circle_person.operator (agent, person, grantee) VALUES
       ($1, $2, NULL), ($3, $4, NULL), ($5, NULL, 'op-voter'), ($6, NULL, 'op-other'), ($7, NULL, 'opc'), ($8, NULL, 'opw')`,
    [own, ana, far, bea, voter, other, keeper, stray],
  )
  await db.query(
    `INSERT INTO motion.motion (id, circle, proposer, title, method, procedure, proposed, deadline) VALUES
       ('m-2031-001', 'opc', $1, 'An agent votes', 'majority', 'majority', '2031-03-01', '2031-03-15')`,
    [ana],
  )
  await db.query(`INSERT INTO motion.roll (circle, motion, member) VALUES ('opc', 'm-2031-001', $1)`, [ana])
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('an agent votes only where its operator votes on the motion itself', async () => {
  assert.equal(await unoperated(own, vote), null, 'Ana is on the roll, her seat counting')
  assert.equal(await unoperated(voter, vote), null, 'opc\'s voter role, whose seats the majority calls')
  assert.equal(await unoperated(keeper, vote), null, 'the motion is opc\'s own')
  const person = await unoperated(far, vote)
  assert.match(person!, /its operator, a person, may not vote on m-2031-001: an agent holds no more than its operator gives it/)
  assert.ok(!person!.includes(bea), 'it names no person')
  assert.match((await unoperated(other, vote))!, /operated by op-other, whose seats m-2031-001's procedure does not call to vote in opc/)
  assert.match((await unoperated(stray, vote))!, /operated by opw, and m-2031-001 is opc's: .* opw gives vote only in its own motions/)
  assert.match((await unoperated(orphan, vote))!, /an agent with no operator: .* an operator giving it vote in opc would allow it/)
})

test('an agent carries out a motion only where its operator answers in the motion\'s circle', async () => {
  assert.equal(await unoperated(own, adopt), null, 'Ana sits in opc')
  assert.equal(await unoperated(voter, adopt), null, 'a role of opc')
  assert.equal(await unoperated(keeper, adopt), null, 'opc itself')
  const person = await unoperated(far, adopt)
  assert.match(person!, /its operator, a person, holds no seat in opc, whose collective mandate for adopt-policy motion:policy:adopt uses/)
  assert.ok(!person!.includes(bea), 'it names no person')
  assert.match((await unoperated(other, adopt))!, /operated by op-other, which is no role of opc/)
  assert.match((await unoperated(stray, adopt))!, /operated by opw, and m-2031-001 is opc's/)
  assert.match((await unoperated(orphan, adopt))!, /an agent with no operator/)
})

test('a person, a command neither a stance nor cited, and a motion not there pass here', async () => {
  assert.equal(await unoperated(ana, vote), null, 'a person is judged by the roll alone')
  assert.equal(await unoperated(bea, adopt), null)
  assert.equal(await unoperated(far, 'motion:motion:propose'), null, 'a proposal\'s power is core\'s to judge')
  assert.equal(await unoperated(far, vote, 'm-2031-999'), null, 'on_roll and carried refuse it')
})

test('the vote, every stance and every cited action carry both agent guards', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(
    `SELECT o.op, f.fn FROM (SELECT op FROM motion.stance_power UNION SELECT op FROM motion.cites) o
     CROSS JOIN (VALUES ('motion.operated(jsonb)'), ('circle_person.human(jsonb)')) f (fn)
     WHERE NOT EXISTS (SELECT FROM cella.guard g WHERE g.op = o.op AND g.fn = f.fn::regprocedure)`,
  )
  assert.deepEqual(rows, [])
  const { rowCount } = await db.query(`SELECT FROM cella.guard WHERE op IN ($1, $2) AND fn = 'motion.operated(jsonb)'::regprocedure`, [vote, adopt])
  assert.equal(rowCount, 2)
})
