// A mandate is a policy, end to end on a seeded Lanterne, through the
// handlers: Lanterne's mandates are policies of the assembly, adopted by
// its founding motion; Julien pays a supplier 2 900 € and is refused
// 3 100 €; the assembly adopts a mandate of 4 000 € a payment, its values
// copied into his role's mandate, and 3 100 € passes; ending the policy
// revokes it, and the next 3 100 € is refused; a mandate policy marking no
// grantee, or a person, is refused at its proposal, and one the assembly
// issues is a root, under no circle's mandate; finance and
// coordination hold theirs through a grantee, and every employee logs
// their time by a mandate of their working circle's members, the
// founding took; and an expense in another currency than the base
// is refused before a cap in euros is compared, never judged by it,
// while the same claim in euros is judged and approved. Run by `cella test e2e mandate`.

import { test as runTest } from 'node:test'
import { createStory } from './story.ts'
export const { before, after, test, story } = createStory()
import assert from 'node:assert/strict'
import pg from 'pg'
import * as motionApi from '@cella/org-motion/api'
import { propose } from '@cella/org-graft-membership-motion/api'
import { closed } from './closed.ts'
import * as timesheetApi from '@cella/org-timesheet/api'
import * as transactionApi from '@cella/org-transaction/api'
import * as expenseApi from '@cella/org-expense/api'
import * as expenseTransactionApi from '@cella/org-graft-expense-transaction/api'
import { type Deps, single } from '@cella/org-db'
import { reader, sign } from './lanterne.ts'

// Transaction's posting grafts' commands, each called with one item,
// answering its write's outcome.
const approve = single(expenseTransactionApi.approve)

// Timesheet's command, called with one item, answering its write's outcome.
const log = single(timesheetApi.logEntry)

// Expense's, transaction's and motion's commands, each called with one item, answering its write's outcome.
const decide = single(expenseApi.approve)
const capture = single(expenseApi.capture)
const submit = single(expenseApi.submit)
const pay = single(transactionApi.pay)
const vote = single(motionApi.vote)

const su = new pg.Client()
let app: pg.Client

const at = (name: string) => `${name}@lanterne.example`
const camille = at('camille')
const julien = at('julien')
const assembly = ['camille', 'yusuf', 'hugo', 'malik', 'julien', 'amina', 'thomas', 'lea', 'chloe', 'sofia'].map(at)
const raised = 'The {role: finance} role holds {power: pay-supplier}, to pay suppliers, up to {limit: 4 000 €} a write'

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
const paying = (date: string, euros: number) => pay({ date, label: 'Imprimerie du Parc: posters', cents: euros * 100 }, as(julien))

// A motion of the assembly carrying one action, passed by consent and
// carried out on its deadline; returns the motion and what was carried.
async function decided(title: string, action: { kind: string; args: Record<string, string> }, from: string, deadline: string) {
  await on(from)
  const { motion } = settled(await propose({ circle: 'ag', title, procedure: 'consent', deadline, body: '', actions: [action] }, as(camille)))
  for (const member of assembly) {
    settled(await vote({ motion, member, stance: 'consent' }, as(member)))
  }
  await on(deadline)
  return { motion, out: await closed(motion, as(camille)) }
}

before(async () => {
  await su.connect()
})

after(async () => {
  await app.end()
  await su.end()
})

test('Lanterne\'s mandates are policies: the assembly\'s founding motion adopted 78, the packs\' open defaults among them, the bills\' chain four since, m-2026-005 two and m-2026-018 ten', async () => {
  assert.deepEqual(
    await one(
      `SELECT count(*)::int AS mandates, count(*) FILTER (WHERE r.kind = 'mandate' AND r.circle = 'ag' AND r.motion = 'm-2021-001')::int AS adopted
       FROM circle.mandate m JOIN policy.policy r ON r.id = m.policy`,
    ),
    { mandates: 94, adopted: 78 },
  )
  assert.deepEqual(
    await one(
      `SELECT m.policy, cella.minor(m."limit")::int AS "limit", to_char(m."from", 'YYYY-MM-DD') AS "from", policy.sentence(w.legal) AS sentence
       FROM circle.mandate m JOIN policy.wording w ON w.policy = m.policy WHERE m.grantee = 'finance' AND m.power = 'pay-supplier'`,
    ),
    { policy: 'm-2021-001/15', limit: 300000, from: '2021-03-01', sentence: 'The finance role holds pay-supplier, to pay suppliers, up to 3 000 € a write' },
  )
})

test('Julien pays a supplier 2 900 € within his 3 000 €, and is refused 3 100 €', async () => {
  await on('2026-11-07')
  settled(await paying('2026-11-07', 2900))
  assert.match(reason(await paying('2026-11-07', 3100)), /the actor holds no mandate for pay-supplier up to 3100\.00 EUR/)
})

let raising = ''

test('the assembly adopts a mandate of 4 000 € a payment, copied into finance\'s mandates, and 3 100 € passes', async () => {
  const { motion, out } = await decided('Finance pays suppliers up to 4 000 €', { kind: 'policy', args: { kind: 'mandate', wording: raised, friendly: 'Finance may pay suppliers up to 4 000 € a payment.' } }, '2026-11-07', '2026-11-21')
  assert.deepEqual(out.map((d) => [d.op, d.state, d.reason ?? '']), [['motion:policy:adopt', 'settled', '']])
  raising = `${motion}/1`
  assert.deepEqual(
    await one(
      `SELECT grantee, power, cella.minor("limit")::int AS "limit", to_char("from", 'YYYY-MM-DD') AS "from", revoked FROM circle.mandate WHERE policy = $1`,
      [raising],
    ),
    { grantee: 'finance', power: 'pay-supplier', limit: 400000, from: '2026-11-21', revoked: null },
  )
  settled(await paying('2026-11-21', 3100))
})

test('ending the policy revokes its mandate, and the next 3 100 € is refused', async () => {
  const { motion, out } = await decided('Finance pays suppliers up to 3 000 € again', { kind: 'end', args: { policy: raising } }, '2026-11-21', '2026-12-05')
  assert.deepEqual(out.map((d) => [d.op, d.state, d.reason ?? '']), [['motion:policy:end', 'settled', '']])
  assert.deepEqual(
    await one(
      `SELECT to_char(r.ends, 'YYYY-MM-DD') AS ends, r.ended_by, to_char(m.revoked, 'YYYY-MM-DD') AS revoked
       FROM policy.policy r JOIN circle.mandate m ON m.policy = r.id WHERE r.id = $1`,
      [raising],
    ),
    { ends: '2026-12-05', ended_by: `${motion}/1`, revoked: '2026-12-05' },
  )
  assert.match(reason(await paying('2026-12-05', 3100)), /the actor holds no mandate for pay-supplier up to 3100\.00 EUR/)
  settled(await paying('2026-12-05', 2900))
})

test('a mandate policy marking no role is refused at its proposal', async () => {
  await on('2026-12-05')
  const unmarked = await propose(
    {
      circle: 'ag',
      title: 'Finance pays suppliers',
      procedure: 'consent',
      deadline: '2026-12-19',
      body: '',
      actions: [{ kind: 'policy', args: { kind: 'mandate', wording: 'Finance holds {power: pay-supplier}' } }],
    },
    as(camille),
  )
  assert.match(reason(unmarked), /a mandate policy names its grantee, a role, as \{role: finance\}, the members of a circle, as \{members: web\}, or of every circle, as \{members: every\}, or a circle, as \{circle: ag\}/)
})

test('Julien\'s finance role and coordination each hold their mandates through a grantee, one key, and no mandate is a person\'s', async () => {
  // Julien holds finance by his seat in Operations; the role holds the
  // mandate, and coordination its collective ones, each one grantee.
  assert.deepEqual(
    await all(
      `SELECT g.id, g.kind, array_agg(DISTINCT m.power ORDER BY m.power) FILTER (WHERE m.power IN ('pay-supplier', 'close-period', 'adopt-policy')) AS powers
       FROM circle.grantee g JOIN circle.mandate m ON m.grantee = g.id
       WHERE g.id IN ('finance', 'coordination') AND m.revoked IS NULL GROUP BY g.id, g.kind ORDER BY g.id`,
    ),
    [
      { id: 'coordination', kind: 'circle', powers: ['adopt-policy'] },
      { id: 'finance', kind: 'role', powers: ['close-period', 'pay-supplier'] },
    ],
  )
  assert.deepEqual(await all(`SELECT circle FROM circle.seat WHERE member = $1 AND role = 'finance' AND until IS NULL`, [julien]), [{ circle: 'operations' }])
  assert.equal(
    (await one<{ n: number }>(`SELECT count(*)::int AS n FROM circle.mandate m WHERE NOT EXISTS (SELECT FROM circle.grantee g WHERE g.id = m.grantee AND g.kind IN ('circle', 'role', 'circle_role', 'members'))`)).n,
    0,
  )
  assert.equal((await one<{ n: number }>(`SELECT count(*)::int AS n FROM circle.grantee WHERE id LIKE '%@%'`)).n, 0, 'no person is a grantee')
})

test('a mandate policy naming a person is refused at its proposal by circle_policy.mandate_flaw: the person\'s role holds it', async () => {
  await on('2026-12-05')
  const personal = await propose(
    {
      circle: 'ag',
      title: 'Julien pays suppliers himself',
      procedure: 'consent',
      deadline: '2026-12-19',
      body: '',
      actions: [{ kind: 'policy', args: { kind: 'mandate', wording: `The {person: ${julien}} holds {power: pay-supplier}, to pay suppliers` } }],
    },
    as(camille),
  )
  assert.match(reason(personal), /a person holds no mandate: a mandate names the role they hold, as \{role: finance\}, the members of a circle they are a member of, as \{members: web\}, or a circle, as \{circle: ag\}/)
  const right = await propose(
    {
      circle: 'ag',
      title: 'Every employee pays suppliers',
      procedure: 'consent',
      deadline: '2026-12-19',
      body: '',
      actions: [{ kind: 'policy', args: { kind: 'mandate', wording: 'Every {right: employee} holds {power: pay-supplier}, to pay suppliers' } }],
    },
    as(camille),
  )
  assert.match(reason(right), /what the law gives every person or member is its legal form's legal mandate, which no motion grants/)
})

test('every employee logs their time by a mandate to the members of their working circle, given by the founding motion', async () => {
  const mandates = await all<{ grantee: string; motion: string; protected: string }>(
    `SELECT m.grantee, r.motion, r.protected FROM circle.mandate m JOIN policy.policy r ON r.id = m.policy WHERE m.power = 'log-time' AND m.revoked IS NULL ORDER BY m.grantee`,
  )
  assert.deepEqual(
    mandates.map((m) => ({ ...m, motion: 'm-2021-001', protected: 'extraordinary' })),
    [
      { grantee: 'members:brand', motion: 'm-2021-001', protected: 'extraordinary' },
      { grantee: 'members:marketing', motion: 'm-2021-001', protected: 'extraordinary' },
      { grantee: 'members:operations', motion: 'm-2021-001', protected: 'extraordinary' },
      { grantee: 'members:web', motion: 'm-2021-001', protected: 'extraordinary' },
    ],
  )
  const employees = await all<{ address: string; may: boolean }>(
    `SELECT w.address, circle_person.may(w.address, 'log-time', NULL, NULL, '2026-12-19', w.address) AS may
     FROM employment.worker w WHERE employment.employed(w.address, '2026-12-19') ORDER BY w.address`,
  )
  assert.ok(employees.length > 0)
  assert.deepEqual(employees.filter((e) => !e.may), [], 'each holds log-time by the mandate of their working circle\'s members')
  await on('2026-12-19')
  settled(await log({ member: julien, day: '2026-12-18', minutes: 90, billable: false, note: 'Supplier reconciliation' }, as(julien)))
})

test('a mandate the assembly issues is a root, whatever the circles hold: finance may approve 3 000 € of expenses, beyond the manager\'s 2 000 €', async () => {
  const wording = 'The {role: finance} role holds {power: approve-expense}, to approve expenses, up to {limit: 3 000 €} a write'
  const { motion, out } = await decided('Finance approves expenses', { kind: 'policy', args: { kind: 'mandate', wording } }, '2026-12-05', '2026-12-19')
  assert.deepEqual(out.map((d) => [d.op, d.state]), [['motion:policy:adopt', 'settled']])
  assert.deepEqual(
    await one(`SELECT m.issuer, m.parent, cella.minor(m."limit")::int AS "limit" FROM circle.mandate m JOIN policy.policy r ON r.id = m.policy WHERE r.motion = $1`, [motion]),
    { issuer: 'ag', parent: null, limit: 300000 },
  )
})

test('an expense in ISK is refused before finance\'s cap in euros is compared, and the same expense in euros is judged and approved', async () => {
  const sofia = at('sofia')
  // A claim of 100 €, submitted.
  const claimed = async (net: number) => {
    const { expense } = settled(await capture({ member: sofia, day: '2026-12-19', label: 'Train to Lyon', category: '6251', net, vat: null, receipt: null }, as(sofia)))
    settled(await submit({ expense }, as(sofia)))
    return expense
  }
  const small = await claimed(100_00)
  // The small one as a claim in krónur would hold it, past its triggers
  // and its log, and set back after, so the log still folds to it.
  const currency = async (code: string) => {
    await su.query('SET session_replication_role = replica')
    await su.query('UPDATE expense.expense SET currency = $2 WHERE id = $1', [small, code])
    await su.query('RESET session_replication_role')
  }
  await currency('ISK')
  let refused = ''
  try {
    // Judged by its guards alone: in the shell its charge would not post,
    // the books being in the base too.
    refused = reason(await decide({ expense: small }, as(julien)))
  } finally {
    await currency('EUR')
  }
  assert.match(refused, /names an amount in ISK, and a mandate's limit is in the org's base, EUR, until foreign exchange is built: record it in EUR, or have it made by someone whose mandate for approve-expense has no limit/)
  assert.equal((await one<{ status: string }>('SELECT status FROM expense.expense WHERE id = $1', [small])).status, 'submitted', 'refused, the claim stands as it was')
  // In euros, the same claim is judged by the caps and approved, its
  // charge posted; an amount in euros past a cap is refused by it, as
  // Julien's 3 100 € payment is above.
  settled(await approve({ expense: small }, as(julien)))
})

test('the log verifies', async () => {
  assert.equal((await one<{ v: boolean }>('SELECT cella.verify_log() AS v')).v, true)
})

if (!process.env.CELLA_STORY) runTest('mandate story', async (t) => story((name, step) => t.test(name, step)))
