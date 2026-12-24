// Every op on a record that exists judges its power over that record's
// own circle, end to end on a seeded Lanterne: every op core's guard on
// the power judges registers how its record's circle is read from the
// record, but those `tools/owned.mjs` lists, each with why; each such
// resolver reads the circle of a record of Lanterne's as the record holds
// it, whatever
// circle its payload names, and no circle for a payload naming no record;
// a resolver whose records Lanterne holds none of reads one staged; an op
// registered the root's by design is judged over the root, whatever circle
// its payload names; Yusuf, Web's lead, archiving a project of Marketing's
// by a write he signed naming Web is refused, the reason naming
// Marketing; and in every slice registering a resolver, a write signed by
// one who holds its power in one circle alone, on a record of another,
// naming the first, is refused, core's guard on the power naming the
// record's circle, but in the slices whose every power is a right of every
// person's. Every write is rolled back, settled or not. Run by `cella test
// e2e owned`.
// covers: all

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Permission } from '@cella/org-commands'
import { write, type Borrow, type Deps } from '@cella/org-db'
import { generate, signer, type Device } from '@cella/org-sign'
import { scope, sign } from './lanterne.ts'

const su = new pg.Client()

before(async () => {
  await su.connect()
})

after(async () => {
  await su.end()
})

// The ops with a power that register no resolver, each judged over the
// circle its payload names, with why, as `cella check flows` reads them
// from the tree's SQL: each makes a record, or its record is a circle,
// or is keyed by the circle it names.
const { named } = (await import(new URL('../../../../../../tools/owned.mjs', import.meta.url).href)) as {
  named: Map<string, string>
}

// How each resolver is tried: the payload member naming its record, a
// value naming no record where a word would not parse, and a record of
// Lanterne's with its circle, by a query answering `payload` and
// `circle`, the record of a circle other than the root's where it holds
// one. Where Lanterne holds none of its records, as it holds no agent,
// import, report, capital call or comment on a project or a proposal,
// `stage` makes one around the notary first, as only a superuser may, in
// a transaction rolled back after.
type Tried = { member: string; none?: unknown; stage?: string; sql: string }
const notRoot = 'ORDER BY r.circle = circle.assembly()'
const camille = 'camille@lanterne.example'
const called = `INSERT INTO account_membership_transaction.subscription (member, account, shares, entry, amount) SELECT r.holder, r.code, 1, 'owned', cella.amount(10000) FROM account.account r WHERE r.parent = account.code('paid-capital') ORDER BY r.code LIMIT 1`
const calls = `SELECT jsonb_build_object('member', c.member) AS payload, a.circle FROM account_membership_transaction.called c JOIN account.account a ON a.code = c.account ORDER BY c.member`
const tried: Record<string, Tried> = {
  'account_membership_payslip_transaction.owning_call(jsonb)': { member: 'member', stage: called, sql: calls },
  'account_membership_transaction.owning_call(jsonb)': { member: 'member', stage: called, sql: calls },
  'account_membership_transaction.owning_capital(jsonb)': { member: 'member', sql: `SELECT jsonb_build_object('member', r.holder) AS payload, r.circle FROM account.account r WHERE r.parent = account.code('paid-capital') ORDER BY r.code` },
  'account_membership_transaction.owning_draw(jsonb)': { member: 'member', sql: `SELECT jsonb_build_object('member', r.holder) AS payload, r.circle FROM account.account r WHERE r.parent = account.code('paid-capital') ORDER BY r.code` },
  'account.owning_account(jsonb)': { member: 'account', sql: `SELECT jsonb_build_object('account', r.code) AS payload, r.circle FROM account.account r ${notRoot}, r.code` },
  'account.owning_accounts(jsonb)': { member: 'accounts', none: ['none'], sql: `SELECT jsonb_build_object('accounts', jsonb_build_array(r.code)) AS payload, r.circle FROM account.account r ${notRoot}, r.code` },
  'account.owning_month(jsonb)': { member: 'month', sql: `SELECT jsonb_build_object('month', r.month) AS payload, r.circle FROM account.period r ORDER BY r.month` },
  'account.owning_period(jsonb)': { member: 'period', sql: `SELECT jsonb_build_object('period', r.month) AS payload, r.circle FROM account.period r ORDER BY r.month` },
  'account.owning_terms(jsonb)': { member: 'terms', sql: `SELECT jsonb_build_object('terms', r.id) AS payload, r.circle FROM account.terms r ORDER BY r.id` },
  'bill.owning(jsonb)': { member: 'bill', sql: `SELECT jsonb_build_object('bill', r.id) AS payload, r.circle FROM bill.bill r ${notRoot}, r.id` },
  'circle_person.owning_agent(jsonb)': { member: 'agent', stage: `INSERT INTO person.person (circle, address, kind, name) VALUES ('marketing', 'owned@lanterne.example', 'agent', 'Owned'); INSERT INTO circle_person.operator (circle, agent, person) VALUES ('marketing', 'owned@lanterne.example', '${camille}')`, sql: `SELECT jsonb_build_object('agent', r.agent) AS payload, r.circle FROM circle_person.operator r ORDER BY r.agent` },
  'circle_person.owning_device(jsonb)': { member: 'key', none: '00', sql: `SELECT jsonb_build_object('key', encode(r.key, 'hex')) AS payload, r.circle FROM person.device r ORDER BY r.address, r.key` },
  'circle_person.owning_person(jsonb)': { member: 'person', sql: `SELECT jsonb_build_object('person', r.address) AS payload, r.circle FROM person.person r ORDER BY r.address` },
  'contact_invoice.owning_invoice(jsonb)': { member: 'invoice', sql: `SELECT jsonb_build_object('invoice', r.id) AS payload, r.circle FROM invoice.invoice r ${notRoot}, r.id` },
  'contact.owning(jsonb)': { member: 'contact', sql: `SELECT jsonb_build_object('contact', r.id) AS payload, r.circle FROM contact.contact r ${notRoot}, r.id` },
  'contact_project.owning_project(jsonb)': { member: 'project', sql: `SELECT jsonb_build_object('project', r.id) AS payload, r.circle FROM project.project r ${notRoot}, r.id` },
  'document_membership.owning_version(jsonb)': { member: 'version', sql: `SELECT jsonb_build_object('version', r.id) AS payload, r.circle FROM document.version r ${notRoot}, r.id` },
  'document.owning(jsonb)': { member: 'document', sql: `SELECT jsonb_build_object('document', r.id) AS payload, r.circle FROM document.document r ${notRoot}, r.id` },
  'document.owning_version(jsonb)': { member: 'version', sql: `SELECT jsonb_build_object('version', r.id) AS payload, r.circle FROM document.version r ${notRoot}, r.id` },
  'employment_membership.owning_worker(jsonb)': { member: 'worker', sql: `SELECT jsonb_build_object('worker', r.address) AS payload, r.circle FROM employment.worker r ${notRoot}, r.address` },
  'expense_file.owning_expense(jsonb)': { member: 'expense', sql: `SELECT jsonb_build_object('expense', r.id) AS payload, r.circle FROM expense.expense r ${notRoot}, r.id` },
  'expense.owning(jsonb)': { member: 'expense', sql: `SELECT jsonb_build_object('expense', r.id) AS payload, r.circle FROM expense.expense r ${notRoot}, r.id` },
  'expense_project.owning_expense(jsonb)': { member: 'expense', sql: `SELECT jsonb_build_object('expense', r.id) AS payload, r.circle FROM expense.expense r ${notRoot}, r.id` },
  'file.owning(jsonb)': { member: 'file', sql: `SELECT jsonb_build_object('file', r.id) AS payload, r.circle FROM file.file r ORDER BY r.id` },
  'import.owning(jsonb)': { member: 'import', stage: `INSERT INTO import.run (circle, id, kind, name, actor, day, dry, settled, refused, lines) VALUES ('operations', 'im-owned', 'csv', 'Owned', '${camille}', '2026-10-24', false, 0, 0, '[]')`, sql: `SELECT jsonb_build_object('import', r.id) AS payload, r.circle FROM import.run r ORDER BY r.id` },
  'invoice.owning(jsonb)': { member: 'invoice', sql: `SELECT jsonb_build_object('invoice', r.id) AS payload, r.circle FROM invoice.invoice r ${notRoot}, r.id` },
  'invoice_project.owning_invoice(jsonb)': { member: 'invoice', sql: `SELECT jsonb_build_object('invoice', r.id) AS payload, r.circle FROM invoice.invoice r ${notRoot}, r.id` },
  'meeting_membership.owning_meeting(jsonb)': { member: 'meeting', sql: `SELECT jsonb_build_object('meeting', r.id) AS payload, r.circle FROM meeting.meeting r ${notRoot}, r.id` },
  'meeting.owning(jsonb)': { member: 'meeting', sql: `SELECT jsonb_build_object('meeting', r.id) AS payload, r.circle FROM meeting.meeting r ${notRoot}, r.id` },
  'membership.owning(jsonb)': { member: 'member', sql: `SELECT jsonb_build_object('member', r.address) AS payload, r.circle FROM membership.member r ORDER BY r.address` },
  'membership_project.owning_project(jsonb)': { member: 'project', sql: `SELECT jsonb_build_object('project', r.id) AS payload, r.circle FROM project.project r ${notRoot}, r.id` },
  'membership_task.owning_task(jsonb)': { member: 'task', sql: `SELECT jsonb_build_object('task', r.id) AS payload, r.circle FROM task.task r ${notRoot}, r.id` },
  'motion.owning(jsonb)': { member: 'motion', sql: `SELECT jsonb_build_object('motion', r.id) AS payload, r.circle FROM motion.motion r ${notRoot}, r.id` },
  'motion_proposal.owning_motion(jsonb)': { member: 'motion', sql: `SELECT jsonb_build_object('motion', r.id) AS payload, r.circle FROM motion.motion r ${notRoot}, r.id` },
  'payslip.owning(jsonb)': { member: 'payslip', sql: `SELECT jsonb_build_object('payslip', r.id) AS payload, r.circle FROM payslip.payslip r ORDER BY r.id` },
  'payslip.owning_run(jsonb)': { member: 'month', sql: `SELECT jsonb_build_object('month', r.month) AS payload, r.circle FROM payslip.run r ORDER BY r.month` },
  'project.owning_comment(jsonb)': { member: 'comment', none: 0, stage: `INSERT INTO project.comment (circle, id, project, author, text, posted) SELECT r.circle, 1, r.id, '${camille}', 'Owned', '2026-10-24' FROM project.project r ${notRoot}, r.id LIMIT 1`, sql: `SELECT jsonb_build_object('comment', c.id) AS payload, r.circle FROM project.comment c JOIN project.project r ON r.id = c.project ORDER BY c.id` },
  'project.owning(jsonb)': { member: 'project', sql: `SELECT jsonb_build_object('project', r.id) AS payload, r.circle FROM project.project r ${notRoot}, r.id` },
  'project_task.owning_task(jsonb)': { member: 'task', sql: `SELECT jsonb_build_object('task', r.id) AS payload, r.circle FROM task.task r ${notRoot}, r.id` },
  'proposal.owning_comment(jsonb)': { member: 'comment', none: 0, stage: `INSERT INTO proposal.comment (circle, id, proposal, author, text, posted) SELECT r.circle, 1, r.id, '${camille}', 'Owned', '2026-10-24' FROM proposal.proposal r ${notRoot}, r.id LIMIT 1`, sql: `SELECT jsonb_build_object('comment', c.id) AS payload, r.circle FROM proposal.comment c JOIN proposal.proposal r ON r.id = c.proposal ORDER BY c.id` },
  'proposal.owning(jsonb)': { member: 'proposal', sql: `SELECT jsonb_build_object('proposal', r.id) AS payload, r.circle FROM proposal.proposal r ${notRoot}, r.id` },
  'report.owning(jsonb)': { member: 'report', stage: `INSERT INTO report.report (circle, id, title, definition, owner, saved) VALUES ('operations', 'owned', 'Owned', '{}', '${camille}', '2026-10-24')`, sql: `SELECT jsonb_build_object('report', r.id) AS payload, r.circle FROM report.report r ORDER BY r.id` },
  'returns.owning_distribution(jsonb)': { member: 'distribution', sql: `SELECT jsonb_build_object('distribution', r.id) AS payload, r.circle FROM returns.distribution r ORDER BY r.id` },
  'returns.owning_terms(jsonb)': { member: 'terms', sql: `SELECT jsonb_build_object('terms', r.id) AS payload, r.circle FROM returns.terms r ORDER BY r.id` },
  'task.owning_comment(jsonb)': { member: 'comment', none: 0, sql: `SELECT jsonb_build_object('comment', c.id) AS payload, r.circle FROM task.comment c JOIN task.task r ON r.id = c.task ${notRoot}, c.id` },
  'task.owning(jsonb)': { member: 'task', sql: `SELECT jsonb_build_object('task', r.id) AS payload, r.circle FROM task.task r ${notRoot}, r.id` },
  'timesheet.owning_entry(jsonb)': { member: 'entry', sql: `SELECT jsonb_build_object('entry', r.id::text) AS payload, r.circle FROM timesheet.entry r ${notRoot}, r.id` },
  'timesheet.owning(jsonb)': { member: 'timesheet', sql: `SELECT jsonb_build_object('timesheet', r.id::text) AS payload, r.circle FROM timesheet.entry r ${notRoot}, r.id` },
  'transaction.owning(jsonb)': { member: 'transaction', sql: `SELECT jsonb_build_object('transaction', r.id) AS payload, r.circle FROM transaction.entry r ORDER BY r.id` },
}

// A circle of Lanterne's other than `circle`, which a crafted payload names.
const decoy = (circle: string | null) => (circle === 'web' ? 'brand' : 'web')

// The circle core's guard on the power judges a write of `op` over first,
// its record's own, by its payload.
const owned = async (op: string, payload: unknown): Promise<string | null> =>
  (await su.query<{ circle: string | null }>('SELECT circle FROM circle_person.owning_of($1, $2::jsonb) LIMIT 1', [op, JSON.stringify(payload)])).rows[0].circle

test('every op with a power registers how its record\'s circle is read from the record, but those that make a record or whose record is a circle', async () => {
  const { rows } = await su.query<{ op: string }>(
    `SELECT p.op FROM cella.power p
     WHERE NOT EXISTS (SELECT FROM circle_person.owning o WHERE o.op = p.op)
       AND NOT EXISTS (SELECT FROM circle.rootward r WHERE r.op = p.op)
     ORDER BY 1`,
  )
  assert.deepEqual(rows.map((r) => r.op).sort(), [...named.keys()].sort())
})

// Runs `fn` in a transaction always rolled back, its resolver's `stage`
// made first around the notary, the notary's triggers on again after it.
async function staged<R>(stage: string | undefined, fn: () => Promise<R>): Promise<R> {
  await su.query('BEGIN')
  try {
    if (stage) {
      await su.query('SET LOCAL session_replication_role = replica')
      await su.query(stage)
      await su.query('SET LOCAL session_replication_role = origin')
    }
    return await fn()
  } finally {
    await su.query('ROLLBACK')
  }
}

test('each resolver reads its record\'s own circle, whatever circle the payload names, and none for a payload naming no record', async () => {
  const { rows } = await su.query<{ op: string; fn: string }>(`SELECT o.op, o.fn::text AS fn FROM circle_person.owning o ORDER BY o.op`)
  assert.deepEqual([...new Set(rows.map((r) => r.fn))].sort(), Object.keys(tried).sort(), 'every resolver is tried')
  for (const { op, fn } of rows) {
    const t = tried[fn]
    assert.equal(await owned(op, { [t.member]: t.none ?? 'no-such-record', circle: 'web' }), null, `${op} names no record and resolves no circle`)
    await staged(t.stage, async () => {
      const { rows: found } = await su.query<{ payload: Record<string, unknown>; circle: string }>(`${t.sql} LIMIT 1`)
      assert.equal(found.length, 1, `Lanterne holds a record ${fn} reads${t.stage ? ', once staged' : ''}`)
      const { payload, circle } = found[0]
      assert.equal(await owned(op, { ...payload, circle: decoy(circle) }), circle, `${op} on a record of ${circle} naming ${decoy(circle)} is judged over ${circle}`)
    })
  }
})

test('an op registered the root\'s by design is judged over the root, whatever circle its payload names', async () => {
  const { rows } = await su.query<{ op: string; root: string }>(`SELECT r.op, circle.assembly() AS root FROM circle.rootward r ORDER BY r.op`)
  assert.ok(rows.length > 0, 'some op is the root\'s by design')
  for (const { op, root } of rows) {
    assert.equal(await owned(op, { circle: 'web' }), root, `${op} naming Web is judged over ${root}`)
  }
})

// A write in a transaction that is always rolled back.
const rolled: Borrow = async (fn) => {
  await su.query('BEGIN')
  try {
    return await fn(su)
  } finally {
    await su.query('ROLLBACK')
  }
}
const as = (actor: string): Deps => ({ db: su, borrow: rolled, actor, sign: sign(actor) })

test('Web\'s lead archiving a project of Marketing\'s by a write he signed naming Web is refused, naming Marketing', async () => {
  const yusuf = 'yusuf@lanterne.example'
  const { rows } = await su.query<{ project: string; web: boolean; marketing: boolean }>(
    `SELECT p.id AS project,
            circle_person.may($1, 'manage-project', NULL, 'web', cella.verdict_date()) AS web,
            circle_person.may($1, 'manage-project', NULL, 'marketing', cella.verdict_date()) AS marketing
     FROM project.project p WHERE p.circle = 'marketing' AND p.archived IS NULL ORDER BY p.id LIMIT 1`,
    [yusuf],
  )
  assert.equal(rows.length, 1, 'Lanterne holds an open project of Marketing\'s')
  const { project, web, marketing } = rows[0]
  assert.deepEqual({ web, marketing }, { web: true, marketing: false }, `${yusuf} manages Web's projects and not Marketing's`)
  const out = await write(as(yusuf), {
    op: 'project:project:archive',
    request: { project, circle: 'web' },
    state: async () => ({ project, circle: 'web', archived: '2026-10-24' }),
    payload: (v) => v,
  })
  assert.equal(out.state, 'refused', `${yusuf} archived ${project} of Marketing by naming Web`)
  assert.match(out.state === 'refused' ? out.reason : '', /^the actor holds manage-project by no mandate covering marketing's records/)
})

// A write in a savepoint of a transaction `staged` holds, always rolled
// back to it.
const nested: Borrow = async (fn) => {
  await su.query('SAVEPOINT owned')
  try {
    return await fn(su)
  } finally {
    await su.query('ROLLBACK TO SAVEPOINT owned')
  }
}

// Margaux, a supplier's buyer the coop knows and no member, worker or
// holder of any seat: staged with a device and a support mandate for one
// power in one circle alone, she holds it there and nowhere else, whatever
// Lanterne's own mandates reach. Her device's line names its algorithm, as
// every device's does.
const margaux = 'margaux.roux@halles-paysannes.example'
const supported = async (power: string, circle: string, device: Device) => {
  await su.query(`SET LOCAL session_replication_role = replica`)
  await su.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), $2, $3, 'owned', cella.verdict_date())`, [device.key, device.alg, margaux])
  await su.query(`INSERT INTO circle.role (id, circle, name) VALUES ('owned', $1, 'Owned')`, [circle])
  await su.query(`INSERT INTO circle.grantee (id, kind) VALUES ('owned', 'role')`)
  await su.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('owned', $1, $2, 'owned', cella.verdict_date() - 1)`, [circle, power])
  await su.query(
    `INSERT INTO circle_person.support_mandate (circle, person, role, organisation, granted, until) VALUES ($1, $2, 'owned', 'Halles Paysannes', cella.verdict_date() - 1, cella.verdict_date() + 29)`,
    [circle, margaux],
  )
  await su.query(`SET LOCAL session_replication_role = origin`)
}

// The slices every op of which needs a power each person holds by a
// right, which reaches every circle (`circle.right`), so no circle a
// payload names widens it: their own guards hold that each acts on what
// is their own.
const everyone = new Map([
  ['circle-person', 'keeping agents, devices and a profile are rights of every person\'s'],
  ['document-membership', 'marking a version read is a right of every person\'s'],
])

// Each write is refused, and core's guard on the power, judged in the
// write's own transaction on its payload, refuses it naming the record's
// circle. The notary judges guards in their owners' order and says the
// first refusal, so where a slice's own guard, before circle-person's,
// refuses the bare payload first, as a bill's approval naming no day does,
// the guard on the power's verdict is read in the write itself; a slice
// is held by an op whose refusal is the guard on the power's own where
// any is.
test('in every slice registering a resolver, a write signed by one holding its power in one circle alone, on a record of another, naming the first, is refused, naming the record\'s circle', async () => {
  const { rows } = await su.query<{ owner: string; op: Permission; fn: string; power: string; amount: string | null }>(
    `SELECT o.owner, o.op, o.fn::text AS fn, p.power, p.amount FROM circle_person.owning o JOIN cella.power p ON p.op = o.op ORDER BY o.owner, o.op`,
  )
  const device = await generate(margaux)
  // Each slice's op refused by the guard on the power's own reason, one
  // refused by another guard first that the guard on the power refuses as
  // well, and what each op of a slice with neither came to.
  const own = new Map<string, string>()
  const judged = new Map<string, string>()
  const came = new Map<string, string[]>()
  for (const r of rows) {
    if (own.has(r.owner)) {
      continue
    }
    const t = tried[r.fn]
    const said = await staged(t.stage, async (): Promise<'own' | 'judged' | string> => {
      const { payload, circle } = (await su.query<{ payload: Record<string, unknown>; circle: string }>(`${t.sql} LIMIT 1`)).rows[0]
      const named = decoy(circle)
      await supported(r.power, named, device)
      const cents = r.amount ? 100 : null
      const { rows: acting } = await su.query<{ there: string | null; here: string | null }>(
        `SELECT circle_person.acting($1, $2, $3::bigint, $4, cella.verdict_date()) AS there, circle_person.acting($1, $2, $3::bigint, $5, cella.verdict_date()) AS here`,
        [margaux, r.power, cents, named, circle],
      )
      const { there, here } = acting[0]
      if (here === null) {
        return `${r.power} is held over ${circle} by a right of every person's`
      }
      assert.equal(there, null, `${margaux} holds ${r.power} over ${named}`)
      assert.ok(here.includes(circle), `her refusal over ${circle} names it: ${here}`)
      const request = { ...payload, circle: named, ...(r.amount ? { [r.amount]: cents } : {}) }
      let verdict: string | null = null
      const out = await write<Record<string, unknown>>(
        { db: su, borrow: nested, actor: margaux, sign: signer(scope, margaux, device) },
        {
          op: r.op,
          request,
          state: async (tx) => {
            verdict = (
              await tx.query<{ why: string | null }>(`SELECT circle_person.acting($1, $2, $3::bigint, circle_person.owned($4, $5::jsonb), cella.verdict_date()) AS why`, [
                margaux,
                r.power,
                cents,
                r.op,
                JSON.stringify(request),
              ])
            ).rows[0].why
            return request
          },
          payload: (v) => v,
        },
      )
      if (out.state !== 'refused') {
        return `written on a record of ${circle} naming ${named}`
      }
      if (out.reason.startsWith(here)) {
        return 'own'
      }
      return (verdict as string | null)?.startsWith(here) ? 'judged' : `refused otherwise: ${out.reason}, the guard on the power saying ${verdict}`
    })
    if (said === 'own') {
      own.set(r.owner, r.op)
    } else if (said === 'judged') {
      judged.set(r.owner, judged.get(r.owner) ?? r.op)
    } else {
      came.set(r.owner, [...(came.get(r.owner) ?? []), `${r.op}: ${said}`])
    }
  }
  const slices = [...new Set(rows.map((r) => r.owner))]
  assert.deepEqual(
    slices.filter((s) => !own.has(s) && !judged.has(s) && !everyone.has(s)).map((s) => `${s}: ${(came.get(s) ?? []).join('; ')}`),
    [],
    'every slice but those of rights has an op so refused',
  )
  for (const [slice, why] of everyone) {
    assert.ok(!own.has(slice) && !judged.has(slice), `${slice} has an op a circle bounds, so it is no slice of rights alone`)
    assert.ok((came.get(slice) ?? []).every((c) => c.includes('by a right of every person\'s')), `${slice}: ${why}`)
  }
  console.log(`refused by the guard on the power: ${[...own].map(([s, op]) => `${s} (${op})`).join(', ')}`)
  console.log(`refused first by another guard, the guard on the power refusing it too: ${[...judged].filter(([s]) => !own.has(s)).map(([s, op]) => `${s} (${op})`).join(', ')}`)
})
