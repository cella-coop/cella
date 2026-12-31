// The governance scenario, end to end on a seeded Lanterne, through the
// handlers: Malik invites a friend by a link, which she takes up on her
// laptop, enrolling it; the assembly admits her and the close seats her
// and subscribes her in its transaction, each an effect citing the one it
// follows; a suspension by motion stops a
// member's writes, and a reinstatement by motion lets them write again;
// circles never nest, so no motion nests one; a
// mandate is granted by motion, a policy copied into its mandate, put to
// a circle holding a mandate it is no wider than and issued under it,
// and one no circle holds a mandate to issue under is put to the
// assembly, which issues it as a root; a grant's issuer is chosen on
// the days the grant applies, so a circle whose mandate ends before it
// is passed over and one whose bounded mandate holds it is not; and a
// lead approves the
// time of their own circle alone, the treasurer everyone's; and the
// motions nobody closed close themselves at their deadline, signed by the
// scope, carrying what they passed. Run by `cella test` on a fresh database.
// tier: smoke

import { test as runTest } from 'node:test'
import { createStory } from './story.ts'
export const { before, after, test, story } = createStory()
import assert from 'node:assert/strict'
import pg from 'pg'
import * as motionApi from '@cella/org-motion/api'
import { circles } from '@cella/org-motion/api'
import type { circles as circleMotions } from '@cella/org-motion/models'
import { close, propose, put } from '@cella/org-graft-membership-motion/api'
import { acceptMember, inviteMember, linkMember } from '@cella/org-membership/api'
import * as timesheetApi from '@cella/org-timesheet/api'
import { single, done, type Deps } from '@cella/org-db'
import { fixture, random, sha256, signer } from '@cella/org-sign'
import { reader, scope, sign } from './lanterne.ts'
import { reacting } from '../src/lib/server/slices.ts'
import { sweep } from '../src/lib/server/due.ts'

// Timesheet's commands, each called with one item, answering its write's outcome.
const approve = single(timesheetApi.approvePeriod)
const log = single(timesheetApi.logEntry)
const submit = single(timesheetApi.submitPeriod)

// Membership's commands, each called with one item, answering its write's outcome.
const accept = single(acceptMember)
const invite = single(inviteMember)
const link_ = single(linkMember)

// Motion's commands, each called with one item, answering its write's outcome.
const proposeAlone = single(motionApi.propose)
const vote = single(motionApi.vote)

const su = new pg.Client()
let app: pg.Client

const malik = 'malik@lanterne.example'
const camille = 'camille@lanterne.example'
const chloe = 'chloe@lanterne.example'
const hugo = 'hugo@lanterne.example'
const yusuf = 'yusuf@lanterne.example'
const thomas = 'thomas@lanterne.example'
const nadia = 'nadia@lanterne.example'
const amina = 'amina@lanterne.example'
const julien = 'julien@lanterne.example'
const coordination = [camille, yusuf, hugo, malik, julien]

async function on(date: string) {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '${date}'`)
  await app?.end()
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
}

const as = (actor: string): Deps =>
  reacting(actor === nadia ? { db: reader(app, actor), actor, sign: signer(scope, nadia, fixture(nadia, 'laptop')) } : { db: reader(app, actor), actor, sign: sign(actor) })
// What a circle's page proposes about it, put as the shell puts it.
const putCircle = async (m: circleMotions.Put, deps: Deps) => propose(await circles.putting(m, deps.db), deps)
const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]
const one = async <R>(sql: string, values: unknown[] = []) => (await all<R>(sql, values))[0]
const head = async () => Number((await one<{ n: string }>('SELECT n FROM cella.head')).n)
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? out.reason ?? '' : '')
const settled = <T>(out: { state: string; value?: T; reason?: string }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}
const status = async (m: string) => (await one<{ status: string }>('SELECT status FROM membership.member WHERE address = $1', [m]))?.status
// A motion closed by Camille, and what its close carried in its
// transaction.
const closing = async (motion: string) => {
  const outcome = await close({ motion }, as(camille))
  settled(outcome)
  return done('motion:motion:close', outcome).then
}

// Every member on a motion's roll consents.
async function consented(motion: string) {
  for (const { member } of await all<{ member: string }>('SELECT member FROM motion.roll WHERE motion = $1', [motion])) {
    settled(await vote({ motion, member, stance: 'consent' }, as(member)))
  }
}

before(async () => {
  await su.connect()
  // The host stages a seat around the notary, as only a superuser may.
  await su.query('SET cella.unbound = on')
  await on('2026-10-24')
})

after(async () => {
  await app.end()
  await su.end()
})

let admission = ''

test('Malik invites Nadia with a link; she takes it up on her laptop, which signs its own enrolment, and the link is spent', async () => {
  const laptop = await fixture(nadia, 'laptop')
  const secret = random()
  const link = await sha256(secret)
  const invited = settled(await invite({ address: nadia, name: 'Nadia Benali', link }, as(malik)))
  assert.deepEqual(invited, { member: nadia, invited: '2026-10-24', link })
  assert.equal(await status(nadia), 'invited')
  assert.equal((await one<{ n: string }>('SELECT count(*) AS n FROM person.device WHERE address = $1', [nadia])).n, '0')

  await assert.rejects(accept({ member: nadia, secret: random(), key: laptop.key, label: 'laptop' }, as(nadia)), /this link is not an invitation of nadia/)
  const other = await fixture(nadia, 'phone')
  const forged = await accept({ member: nadia, secret, key: other.key, label: 'phone' }, as(nadia))
  assert.equal(forged.state, 'refused', 'a device is enrolled only by an acceptance it signs itself')
  assert.equal((await one<{ n: string }>('SELECT count(*) AS n FROM person.device WHERE address = $1', [nadia])).n, '0')

  const accepted = settled(await accept({ member: nadia, secret, key: laptop.key, label: 'laptop' }, as(nadia)))
  assert.deepEqual(accepted, { member: nadia, link, key: laptop.key, accepted: '2026-10-24' })
  assert.deepEqual(
    await one(`SELECT label, to_char(enrolled, 'YYYY-MM-DD') AS enrolled, enrolled_by FROM person.device WHERE address = $1`, [nadia]),
    { label: 'laptop', enrolled: '2026-10-24', enrolled_by: null },
  )
  await assert.rejects(accept({ member: nadia, secret, key: laptop.key, label: 'laptop' }, as(nadia)), /has taken up their invitation already/)
  const spent = await link_({ member: nadia, link: await sha256(random()) }, as(malik))
  assert.match(reason(spent), /has taken up their invitation/, 'no new link once one is taken up')
})

test('only the assembly admits, the one circle holding the collective admit-member: coordination may not; Malik proposes Nadia\'s admission to the assembly', async () => {
  const astray = await propose(
    { circle: 'coordination', title: 'Admit Nadia', procedure: 'consent', deadline: '2026-11-07', body: '', actions: [{ kind: 'admit', args: { member: nadia, shares: 20 } }] },
    as(camille),
  )
  assert.match(reason(astray), /coordination holds no collective mandate for admit-member, so its motion may not admit a member/)

  const proposed = settled(await put({ kind: 'admit', args: { member: nadia, shares: 20 }, deadline: '2026-11-07', body: 'Nadia has worked with marketing since spring.' }, as(malik)))
  admission = proposed.motion
  assert.equal(admission, 'm-2026-031')
  const d = await one<{ circle: string; title: string; roll: string }>(
    `SELECT circle, title, (SELECT count(*) FROM motion.roll r WHERE r.motion = d.id) AS roll FROM motion.motion d WHERE id = $1`,
    [admission],
  )
  assert.deepEqual(d, { circle: 'ag', title: 'Admit Nadia Benali as a member', roll: '10' })
  await consented(admission)

  // Admitting a person goes to a secret ballot: the log keeps each stance's
  // commitment and its actor, never the stance; a member reads their own
  // stance alone, and the tally is sealed until the close.
  assert.equal((await one<{ ballot: string }>('SELECT ballot FROM motion.motion WHERE id = $1', [admission])).ballot, 'secret')
  const logged = await all<{ actor: string; stance: Record<string, unknown> }>(
    `SELECT actor, form -> 'stance' AS stance FROM cella.log WHERE op = 'motion:motion:vote' AND form ->> 'motion' = $1`,
    [admission],
  )
  assert.equal(logged.length, 10)
  assert.ok(logged.every((l) => typeof l.stance === 'object' && '$commit' in l.stance), JSON.stringify(logged[0]))
  await app.query(`SELECT set_config('cella.actor', $1, false)`, [camille])
  const read = (await app.query<{ member: string }>('SELECT member FROM motion.vote WHERE motion = $1', [admission])).rows
  assert.deepEqual(read, [{ member: camille }])
  const tally = (await app.query('SELECT passes, counted, given, quorate FROM motion.tally($1)', [admission])).rows[0]
  assert.deepEqual(tally, { passes: null, counted: null, given: null, quorate: null })
  await app.query(`SELECT set_config('cella.actor', '', false)`)
  assert.equal((await one<{ n: string }>('SELECT count(*) AS n FROM motion.vote WHERE motion = $1', [admission])).n, '10')
})

test('the close admits Nadia and seats her in the assembly, an effect in its transaction, and her subscription an effect of the admission; she signs from the laptop she took up her invitation on', async () => {
  await on('2026-11-07')
  const before = await head()
  const outcome = await close({ motion: admission }, as(camille))
  settled(outcome)
  const [admitted] = done('motion:motion:close', outcome).then
  assert.deepEqual([admitted.op, admitted.state, admitted.then.map((d) => [d.op, d.state])], ['membership:member:admit', 'settled', [['account:capital:subscribe', 'settled']]])
  assert.equal(await head(), before + 3, 'the close and its effects, consecutive in the log')
  assert.deepEqual(
    await all<{ op: string; cause: string | null }>('SELECT op, cause FROM cella.log WHERE n > $1 ORDER BY n', [before]),
    [
      { op: 'motion:motion:close', cause: null },
      { op: 'membership:member:admit', cause: String(before + 1) },
      { op: 'account:capital:subscribe', cause: String(before + 2) },
    ],
  )
  assert.equal(await status(nadia), 'active')
  // Closed, the secret ballot's tally opens to every member.
  assert.deepEqual(
    (await app.query('SELECT passes, counted, given, quorate FROM motion.tally($1)', [admission])).rows[0],
    { passes: true, counted: 10, given: 10, quorate: true },
  )
  assert.deepEqual(
    await one('SELECT circle, role, to_char(since, \'YYYY-MM-DD\') AS since FROM circle.seat WHERE member = $1', [nadia]),
    { circle: 'ag', role: null, since: '2026-11-07' },
  )
  assert.deepEqual(
    await one(`SELECT label, to_char(enrolled, 'YYYY-MM-DD') AS enrolled FROM person.device WHERE address = $1`, [nadia]),
    { label: 'laptop', enrolled: '2026-10-24' },
  )
  // A member, she invites by the mandate of the assembly's members; she is no
  // employee, so logging time is no right of hers.
  settled(await invite({ address: 'yara@lanterne.example', name: 'Yara Haddad', link: await sha256(random()) }, as(nadia)))
  assert.match(reason(await log({ member: nadia, day: '2026-11-07', minutes: 240, billable: true }, as(nadia))), /the actor holds no mandate for log-time/)
})

test('Chloé suspended by the assembly\'s motion: carried out in the close\'s transaction, her writes are refused', async () => {
  const proposed = settled(await put({ kind: 'suspend', args: { member: chloe }, deadline: '2026-11-14', body: '' }, as(camille)))
  await consented(proposed.motion)
  await on('2026-11-14')
  const outcome = await close({ motion: proposed.motion }, as(camille))
  settled(outcome)
  const then = done('motion:motion:close', outcome).then
  assert.deepEqual(then.map((d) => [d.op, d.state]), [['membership:member:suspend', 'settled']])
  assert.equal(await status(chloe), 'suspended')

  const logged = await log({ member: chloe, day: '2026-11-14', minutes: 60, billable: false }, as(chloe))
  assert.equal(logged.state, 'refused')
  const open = settled(await put({ kind: 'seat', args: { circle: 'marketing', member: nadia }, deadline: '2026-11-21', body: '' }, as(malik)))
  const stance = await vote({ motion: open.motion, member: chloe, stance: 'object' }, as(chloe))
  assert.match(reason(stance), /the member (to seat )?is (not on the roll|not an active member)/)
})

test('circles never nest: no circle has a parent, and a motion to nest one carries no action the org knows', async () => {
  const columns = await all<{ c: string }>(`SELECT column_name AS c FROM information_schema.columns WHERE table_schema = 'circle' AND table_name = 'circle'`)
  assert.equal(columns.some((r) => r.c === 'parent' || r.c === 'path'), false)
  assert.deepEqual(await all(`SELECT id FROM circle.circle WHERE assembly`), [{ id: 'ag' }])
  assert.equal((await all(`SELECT FROM motion.carries WHERE kind = 'nest'`)).length, 0)
  assert.equal((await all(`SELECT FROM circle.mandate WHERE power = 'nest-circle'`)).length, 0)
  await on('2026-11-14')
  // A nesting is no kind of action the motion feat knows, so the proposal
  // cannot even be written.
  await assert.rejects(
    proposeAlone(
      { circle: 'coordination', title: 'Nest Brand under Marketing', procedure: 'consent', deadline: '2026-11-21', body: '', actions: [{ kind: 'nest', args: { circle: 'brand', parent: 'marketing' } }] },
      as(hugo),
    ),
    /action_kind_fkey/,
  )
})

test('coordination grants the finance role send-quote by motion, under the send-quote the assembly grants it, a mandate policy of coordination\'s, copied into its mandate; Brand, first by id and holding adopt-policy alone, is passed over', async () => {
  // Coordination issues a mandate only under one it holds: the assembly
  // grants it send-quote first, and Brand adopt-policy and no send-quote.
  const issuing = settled(
    await propose(
      {
        circle: 'ag',
        title: 'Coordination grants the working circles send-quote, and Brand adopts policies',
        procedure: 'consent',
        deadline: '2026-11-28',
        body: '',
        actions: [
          { kind: 'policy', args: { kind: 'mandate', wording: 'The {circle: coordination} circle holds {power: send-quote}, to grant the working circles\' roles quotes, by motion, up to {limit: 15 000 €} a write' } },
          { kind: 'policy', args: { kind: 'mandate', wording: 'The {circle: brand} circle holds {power: adopt-policy}, to adopt policies, by motion' } },
        ],
      },
      as(camille),
    ),
  )
  // Chloé, suspended, gives no stance; consent passes with no objection.
  for (const { member } of await all<{ member: string }>('SELECT member FROM motion.roll WHERE motion = $1 AND member <> $2', [issuing.motion, chloe])) {
    settled(await vote({ motion: issuing.motion, member, stance: 'consent' }, as(member)))
  }
  await on('2026-11-28')
  assert.deepEqual((await closing(issuing.motion)).map((d) => [d.op, d.state]), [
    ['motion:policy:adopt', 'settled'],
    ['motion:policy:adopt', 'settled'],
  ])
  // A grant wider than coordination's 15 000 € is coordination's to issue
  // under nothing, so it is the assembly's.
  const decider = async (grant: Record<string, unknown>) =>
    (await one<{ d: string }>(`SELECT motion.decider('operations', ARRAY['adopt-policy', 'send-quote'], '2026-11-28', $1) AS d`, [grant])).d
  assert.equal(await decider({ power: 'send-quote', limit: 2000000 }), 'ag')
  assert.equal(await decider({ power: 'send-quote', limit: 500000 }), 'coordination')
  const put: circleMotions.Put = { circle: 'operations', kind: 'grant', args: { role: 'finance', power: 'send-quote', text: 'send a quote', limit: 5000 }, deadline: '2026-12-05', body: '' }
  assert.equal((await circles.putting(put, app)).circle, 'coordination')
  const proposed = settled(await putCircle(put, as(camille)))
  for (const m of coordination) {
    settled(await vote({ motion: proposed.motion, member: m, stance: 'consent' }, as(m)))
  }
  await on('2026-12-05')
  assert.deepEqual((await closing(proposed.motion)).map((d) => [d.op, d.state]), [['motion:policy:adopt', 'settled']])
  assert.equal(
    (await one<{ parent: string }>(`SELECT p.grantee AS parent FROM circle.mandate m JOIN circle.mandate p ON p.id = m.parent WHERE m.grantee = 'finance' AND m.power = 'send-quote'`)).parent,
    'coordination',
  )
  const granted = await one(
    `SELECT m.power, cella.minor(m."limit")::int AS "limit", to_char(m."from", 'YYYY-MM-DD') AS "from", r.circle, policy.sentence(w.legal) AS sentence
     FROM circle.mandate m JOIN policy.policy r ON r.id = m.policy JOIN policy.wording w ON w.policy = r.id
     WHERE m.grantee = 'finance' AND m.power = 'send-quote'`,
  )
  assert.deepEqual(granted, {
    power: 'send-quote',
    limit: 500000,
    from: '2026-12-05',
    circle: 'coordination',
    sentence: 'The finance role holds send-quote, to send a quote, up to 5 000 € a write',
  })
})

test('Hugo, Brand\'s lead, may not approve Thomas\'s time, which is Web\'s; Yusuf, Web\'s lead, may', async () => {
  await on('2026-11-02')
  settled(await log({ member: thomas, day: '2026-10-30', minutes: 420, billable: true, circle: 'web' }, as(thomas)))
  settled(await submit({ member: thomas, month: '2026-10', circle: 'web' }, as(thomas)))
  const astray = await approve({ member: thomas, month: '2026-10', circle: 'web' }, as(hugo))
  // Web's months are not Hugo's to read, so his approval is refused as one
  // of a month not there, telling nothing of Thomas's.
  assert.equal(reason(astray), 'the member has no timesheet for 2026-10 in web. Name a month its member logged time in.')
  settled(await approve({ member: thomas, month: '2026-10', circle: 'web' }, as(yusuf)))
})

test('Thomas\'s time for Brand in October is a month of its own: Web\'s approved takes no more Web time and Brand\'s stays open, which Yusuf is refused and Hugo approves', async () => {
  settled(await log({ member: thomas, day: '2026-10-29', minutes: 60, billable: false, circle: 'brand' }, as(thomas)))
  assert.deepEqual(await all(`SELECT circle, state, hours::float8 AS hours FROM timesheet.sheet WHERE member = $1 AND month = '2026-10' ORDER BY circle`, [thomas]), [
    { circle: 'brand', state: 'open', hours: 1 },
    { circle: 'web', state: 'approved', hours: (await one<{ h: number }>(`SELECT (sum(minutes) / 60.0)::float8 AS h FROM timesheet.entry WHERE member = $1 AND circle = 'web' AND to_char(day, 'YYYY-MM') = '2026-10'`, [thomas])).h },
  ])
  const late = await log({ member: thomas, day: '2026-10-29', minutes: 60, billable: true, circle: 'web' }, as(thomas))
  assert.match(reason(late), /the member's 2026-10 in web was approved on 2026-11-02: it takes no new entries/)
  settled(await submit({ member: thomas, month: '2026-10', circle: 'brand' }, as(thomas)))
  const astray = await approve({ member: thomas, month: '2026-10', circle: 'brand' }, as(yusuf))
  assert.equal(reason(astray), 'the member has no timesheet for 2026-10 in brand. Name a month its member logged time in.')
  settled(await approve({ member: thomas, month: '2026-10', circle: 'brand' }, as(hugo)))
})

test('Julien, seated in the assembly as treasurer, approves Amina\'s time, which is Web\'s', async () => {
  settled(await log({ member: amina, day: '2026-10-30', minutes: 300, billable: true, circle: 'web' }, as(amina)))
  settled(await submit({ member: amina, month: '2026-10', circle: 'web' }, as(amina)))
  settled(await approve({ member: amina, month: '2026-10', circle: 'web' }, as(julien)))
})

test('a grant no circle holds a mandate to issue under is put to the assembly: coordination and Brand, holding adopt-policy and no approve-expense, are passed over, and the assembly grants finance one as a root', async () => {
  await on('2026-12-01')
  const proposed = settled(
    await putCircle({ circle: 'operations', kind: 'grant', args: { role: 'finance', power: 'approve-expense', text: 'approve expenses', limit: 3000 }, deadline: '2026-12-08', body: '' }, as(camille)),
  )
  assert.equal((await one<{ circle: string }>('SELECT circle FROM motion.motion WHERE id = $1', [proposed.motion])).circle, 'ag')
  for (const { member } of await all<{ member: string }>('SELECT member FROM motion.roll WHERE motion = $1 AND member <> $2', [proposed.motion, chloe])) {
    settled(await vote({ motion: proposed.motion, member, stance: 'consent' }, as(member)))
  }
  await on('2026-12-08')
  assert.deepEqual((await closing(proposed.motion)).map((d) => [d.op, d.state]), [['motion:policy:adopt', 'settled']])
  assert.deepEqual(
    await one(`SELECT issuer, parent, cella.minor("limit")::int AS "limit" FROM circle.mandate WHERE grantee = 'finance' AND power = 'approve-expense'`),
    { issuer: 'ag', parent: null, limit: 300000 },
  )
})

// Every member on a motion's roll but Chloé, suspended, consents.
async function consentedBut(motion: string) {
  for (const { member } of await all<{ member: string }>('SELECT member FROM motion.roll WHERE motion = $1 AND member <> $2', [motion, chloe])) {
    settled(await vote({ motion, member, stance: 'consent' }, as(member)))
  }
}

let widened = ''

test('a grant\'s issuer is chosen on the days the grant applies: Brand, whose approve-expense the assembly narrows from before the deadline, is passed over and the grant put to the assembly, not refused', async () => {
  const issuing = settled(
    await propose(
      {
        circle: 'ag',
        title: 'Brand approves expenses, and sends quotes until June',
        procedure: 'consent',
        deadline: '2026-12-15',
        body: '',
        actions: [
          { kind: 'policy', args: { kind: 'mandate', wording: 'The {circle: brand} circle holds {power: approve-expense}, to approve expenses, by motion, up to {limit: 2 000 €} a write' } },
          { kind: 'policy', args: { kind: 'mandate', wording: 'The {circle: brand} circle holds {power: send-quote}, to send quotes, by motion, up to {limit: 10 000 €} a write', until: '2027-06-30' } },
        ],
      },
      as(camille),
    ),
  )
  await consentedBut(issuing.motion)
  await on('2026-12-15')
  assert.deepEqual((await closing(issuing.motion)).map((d) => [d.op, d.state]), [
    ['motion:policy:adopt', 'settled'],
    ['motion:policy:adopt', 'settled'],
  ])
  // The assembly narrows Brand's approve-expense to 500 € a write from
  // 10 January, so the one standing today ends before a grant deciding
  // on 15 January applies.
  const policy = (await one<{ policy: string }>(`SELECT policy FROM circle.mandate WHERE grantee = 'brand' AND power = 'approve-expense'`)).policy
  const narrowing = settled(
    await putCircle(
      { circle: 'brand', kind: 'change', args: { policy, circle: 'brand', power: 'approve-expense', text: 'approve expenses', limit: 500, from: '2027-01-10' }, deadline: '2026-12-22', body: '' },
      as(camille),
    ),
  )
  await consentedBut(narrowing.motion)
  await on('2026-12-22')
  assert.deepEqual((await closing(narrowing.motion)).map((d) => [d.op, d.state]), [['motion:policy:adopt', 'settled']])
  const expense: circleMotions.Put = { circle: 'operations', kind: 'grant', args: { role: 'finance', power: 'approve-expense', text: 'approve expenses', limit: 1000 }, deadline: '2027-01-15', body: '' }
  widened = settled(await putCircle(expense, as(camille))).motion
  assert.equal((await one<{ circle: string }>('SELECT circle FROM motion.motion WHERE id = $1', [widened])).circle, 'ag')
})

test('a send-quote grant until March is put to Brand, whose send-quote ends in June, the first by id, not to coordination, whose has no end; both grants are issued as they were put', async () => {
  const quote: circleMotions.Put = {
    circle: 'operations',
    kind: 'grant',
    args: { role: 'finance', power: 'send-quote', text: 'send a quote', limit: 1000, until: '2027-03-31' },
    deadline: '2027-01-15',
    body: '',
  }
  const bounded = settled(await putCircle(quote, as(camille)))
  assert.equal((await one<{ circle: string }>('SELECT circle FROM motion.motion WHERE id = $1', [bounded.motion])).circle, 'brand')
  await consentedBut(widened)
  await consentedBut(bounded.motion)
  await on('2027-01-15')
  assert.deepEqual((await closing(widened)).map((d) => [d.op, d.state]), [['motion:policy:adopt', 'settled']])
  assert.deepEqual((await closing(bounded.motion)).map((d) => [d.op, d.state]), [['motion:policy:adopt', 'settled']])
  assert.deepEqual(
    await all(
      `SELECT m.issuer, p.grantee AS parent, to_char(m.until, 'YYYY-MM-DD') AS until FROM circle.mandate m LEFT JOIN circle.mandate p ON p.id = m.parent
       WHERE m.grantee = 'finance' AND cella.minor(m."limit") = 100000 ORDER BY m.power`,
    ),
    [
      { issuer: 'ag', parent: null, until: null },
      { issuer: 'brand', parent: 'brand', until: '2027-03-31' },
    ],
  )
})

test('Chloé reinstated by the assembly\'s motion: carried out in the close\'s transaction, she logs her time again, and no motion reinstates her twice', async () => {
  await on('2027-01-15')
  const proposed = settled(await put({ kind: 'reinstate', args: { member: chloe }, deadline: '2027-01-29', body: '' }, as(camille)))
  // Chloé, suspended, is on its roll and gives no stance.
  await consentedBut(proposed.motion)
  await on('2027-01-29')
  const then = await closing(proposed.motion)
  assert.deepEqual(then.map((d) => [d.op, d.state]), [['membership:member:reinstate', 'settled']])
  assert.deepEqual(
    await one(`SELECT status, to_char(suspended, 'YYYY-MM-DD') AS suspended, to_char(reinstated, 'YYYY-MM-DD') AS reinstated FROM membership.member WHERE address = $1`, [chloe]),
    { status: 'active', suspended: '2026-11-14', reinstated: '2027-01-29' },
  )
  settled(await log({ member: chloe, day: '2027-01-29', minutes: 60, billable: false }, as(chloe)))
  assert.match(reason(await put({ kind: 'reinstate', args: { member: chloe }, deadline: '2027-02-12', body: '' }, as(camille))), /the member is active, not suspended/)
})

// Motion's calls take lists (architecture/record-changes.md, "Plural calls"): a call of
// several is one entry, signed once, whole as its label declares.
test('a call of two proposals is one entry taking two numbers, a call with one refused proposes neither, and a call of stances applies each alone', async () => {
  await on('2027-02-01')
  const motion = (title: string, deadline = '2027-02-15') => ({ circle: 'coordination', title, procedure: 'consent', deadline, body: '', actions: [] })
  const before = await head()
  const two = await motionApi.propose([motion('Repaint the workshop'), motion('Mend the gate')], as(camille))
  assert.deepEqual(two.refused, [])
  const [a, b] = two.applied.map((p) => p.motion)
  assert.equal(Number(b.split('-')[2]), Number(a.split('-')[2]) + 1, 'the second proposal takes the number after the first')
  assert.equal(two.entry, before + 1, 'the call is one entry')
  const logged = await one<{ form: { $call: unknown[] } }>('SELECT form FROM cella.log WHERE n = $1', [two.entry])
  assert.equal(logged.form.$call.length, 2, 'the entry holds both proposals')

  const whole = await motionApi.propose([motion('Plant the hedge'), motion('Too late', '2027-01-20')], as(camille))
  assert.deepEqual(whole.applied, [])
  assert.equal(whole.entry, null)
  assert.deepEqual(whole.refused.map((r) => r.item), [0, 1], 'every item is refused by its place')
  assert.match(whole.refused[1].reason, /deadline, 2027-01-20, does not come after \d{4}-\d{2}-\d{2}, the day it is proposed/)
  assert.equal(await head(), before + 1, 'nothing applied, so nothing is logged')

  // Chloé's reinstatement closed on 29 January: a stance on it is refused,
  // and the stance beside it stands alone.
  const closed = (await one<{ id: string }>(`SELECT id FROM motion.motion WHERE closed IS NOT NULL ORDER BY closed DESC, proposed DESC LIMIT 1`)).id
  const stances = await motionApi.vote([{ motion: a, member: camille, stance: 'consent' }, { motion: closed, member: camille, stance: 'consent' }], as(camille))
  assert.equal(stances.applied.length, 1)
  assert.deepEqual(stances.refused.map((r) => [r.item, r.reason]), [[1, `${closed} is closed`]])
  assert.equal(stances.entry, before + 2)

  const read = await motionApi.motion(reader(app, camille), [b, 'm-2099-999', a])
  assert.deepEqual(read.map((m) => [m.id, m.given.length]), [[b, 0], [a, 1]], 'the motions asked, in their order, one not there left out')
})

// A motion nobody closes closes itself at its deadline (motion's index.md,
// "At its deadline"): the server's sweep closes it as the scope, with no
// person's write, the close the shell runs, carrying what it passed.
test('at their deadline the motions nobody closed close themselves, signed by the scope: Chloé\'s suspension carried out, a motion objected to deciding nothing, and none closed twice', async () => {
  await on('2027-02-08')
  const suspension = settled(await put({ kind: 'suspend', args: { member: chloe }, deadline: '2027-02-15', body: '' }, as(camille)))
  await consented(suspension.motion)
  const open = await all<{ id: string }>(`SELECT id FROM motion.motion WHERE closed IS NULL AND deadline = '2027-02-15' AND id <> $1 ORDER BY id`, [suspension.motion])
  const objected = open[0].id
  settled(await vote({ motion: objected, member: yusuf, stance: 'object' }, as(yusuf)))
  await sweep(reader(app, ''), (actor) => ({ db: reader(app, actor) }))
  const still = await all<{ n: string }>('SELECT count(*) AS n FROM motion.motion WHERE closed IS NULL AND id = ANY($1)', [[suspension.motion, ...open.map((o) => o.id)]])
  assert.equal(still[0].n, String(open.length + 1), 'none closes before its deadline')

  await on('2027-02-15')
  const before = await head()
  const swept = await sweep(reader(app, ''), (actor) => ({ db: reader(app, actor) }))
  assert.ok(swept.length >= open.length + 1, JSON.stringify(swept))
  assert.ok(swept.every((d) => d.op === 'motion:motion:close' && d.state === 'settled'), JSON.stringify(swept.map((d) => [d.state, d.reason])))
  const closes = await all<{ actor: string; motion: string; scoped: boolean }>(
    `SELECT l.actor, l.form ->> 'motion' AS motion, r.device = cella.notary_key() AS scoped
     FROM cella.log l JOIN cella.receipt r ON r.n = l.receipt WHERE l.n > $1 AND l.op = 'motion:motion:close'`,
    [before],
  )
  assert.ok(closes.every((c) => c.actor === scope && c.scoped), 'every close is the scope\'s, signed by its key in office')
  assert.ok([suspension.motion, ...open.map((o) => o.id)].every((m) => closes.some((c) => c.motion === m)))
  assert.equal(await status(chloe), 'suspended', 'the close carried out the suspension it passed')
  const carried = await all<{ op: string; actor: string }>(
    `SELECT e.op, e.actor FROM cella.log e JOIN cella.log c ON c.n = e.cause WHERE c.op = 'motion:motion:close' AND c.form ->> 'motion' = $1`,
    [suspension.motion],
  )
  assert.deepEqual(carried, [{ op: 'membership:member:suspend', actor: scope }], 'its effect acts for the scope, who closed it')
  assert.deepEqual(
    await one('SELECT passes FROM motion.tally($1)', [objected]),
    { passes: false },
    'the motion objected to fails',
  )
  assert.equal((await one<{ n: string }>(`SELECT count(*) AS n FROM cella.log e JOIN cella.log c ON c.n = e.cause WHERE c.form ->> 'motion' = $1`, [objected])).n, '0', 'and decides nothing')

  assert.deepEqual(await sweep(reader(app, ''), (actor) => ({ db: reader(app, actor) })), [], 'nothing is due once closed')
  assert.match(reason(await close({ motion: suspension.motion }, as(camille))), /closed on 2027-02-15/, 'a member\'s close after the scope\'s finds it closed')
})

test('the log verifies', async () => {
  assert.equal((await one<{ v: boolean }>('SELECT cella.verify_log() AS v')).v, true)
})

if (!process.env.CELLA_STORY) runTest('governance story', async (t) => story((name, step) => t.test(name, step)))
