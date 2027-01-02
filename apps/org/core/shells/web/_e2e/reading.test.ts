// The reading scenario, end to end on a seeded Lanterne, through the built
// shell outside dev mode, each page read as a signed-in member: reading
// follows the mandates, so Inès, in Web and no member, reads Web's
// expenses and not Marketing's, Chloé, a member, every circle's by open
// books, and Web's lead Web's time alone; Chloé, a
// designer holding no power over pay or the books, reads her own pay and
// capital and no colleague's; Julien, in finance, reads everyone's; what
// sums the whole, the statements, an entry's amount and a share the 2025
// surplus would give, is the same whoever reads it; a member's personal
// values in the log open to them, never to a colleague; what a function
// reading as its owner returns, a share that divides the whole or a
// motion's count, is kept to whoever reads it, so Inès and Paul, who
// left, read nothing of a record another circle owns through one, nor
// through a view the app reads, which reads as its reader, an expense's
// claim or a document's adoption among them, or is declared shared, as
// seven are; through the reads the shell composes, Inès, who sees the
// assembly's motion to adopt Coordination's rate card and not the card,
// reads neither the version's id nor its hash, and no claim on an
// expense she may not read nor its claimant's name; a query a slice
// writes in SQL reads as its reader, so she reads the tasks of Web's
// project and none of Marketing's through it; a saved report reads for
// whoever runs it, through the analytics shell;
// and a server logging in as the superuser reads as the app role all the
// same. Run by `cella test e2e reading`.
// covers: account account-membership account-membership-returns-transaction account-transaction bill contact-invoice document document-membership document-motion employment-membership employment-membership-motion expense expense-membership expense-project invoice invoice-project meeting-membership membership-motion membership-project motion motion-returns payslip-returns returns-timesheet payslip project project-task project-timesheet report timesheet transaction

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import * as personApi from '@cella/org-person/api'
import { scoped } from '@cella/org-analytics/api'
import { custom, save as saves } from '@cella/org-report/api'
import { propose } from '@cella/org-graft-membership-motion/api'
import { asked, onDocument, slice as adoptions } from '@cella/org-graft-document-motion/api'
import { claim, claims } from '@cella/org-graft-expense-membership/api'
import { reading as opened, type Reading } from './port.ts'
import { Shell } from './serve.ts'
import { reader, sign } from './lanterne.ts'
import { ask, single, Unfit, type Query } from '@cella/org-db'
import { queried, slices } from '../src/lib/server/slices.ts'

// Person's commands, each called with one item, answering its write's outcome.
const profile = single(personApi.profile)

const su = new pg.Client()
const shell = new Shell(su)
let app: pg.Client
let analytics: Reading

const camille = 'camille@lanterne.example'
const chloe = 'chloe@lanterne.example'
const ines = 'ines@lanterne.example'
const julien = 'julien@lanterne.example'
const lea = 'lea@lanterne.example'
const paul = 'paul@lanterne.example'
const yusuf = 'yusuf@lanterne.example'

const page = async (path: string, actor: string) => {
  const p = await shell.page(path, actor)
  return { status: p.status, text: p.text }
}

// Raw queries on the app's role, reading as `actor`.
const reading = async (actor: string, sql: string, values: unknown[] = []) => {
  await app.query(`SELECT set_config('cella.actor', $1, false)`, [actor])
  return (await app.query(sql, values)).rows
}

before(async () => {
  await su.connect()
  analytics = await opened(su, 40, '2026-10-24')
  await shell.start('2026-10-24', analytics.env)
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
})

after(async () => {
  await app.end()
  await shell.stop()
  analytics?.stop()
  await su.end()
})

test('a worker reads their own payslips and no colleague\'s; finance reads every one', async () => {
  const own = await page('/payslips', chloe)
  assert.equal(own.status, 200)
  assert.ok(own.text.includes(`2026-09~${chloe}`), 'Chloé reads her September payslip')
  assert.ok(!own.text.includes(`~${camille}`), 'and not Camille\'s')
  assert.equal((await page(`/payslips/2026-09~${camille}`, chloe)).status, 404, 'a colleague\'s payslip is none to her')

  const all = await page('/payslips', julien)
  for (const member of [camille, chloe, julien]) {
    assert.ok(all.text.includes(`2026-09~${member}`), `Julien reads ${member}'s`)
  }
  assert.equal((await page(`/payslips/2026-09~${camille}`, julien)).status, 200)
})

test('reading follows the mandates: Inès reads Web\'s expenses and not Marketing\'s, Chloé every circle\'s by open books, and her own pay and not Yusuf\'s', async () => {
  // Across circles, so the page holds every expense she may read.
  const scoped = await page('/expenses?across=1', ines)
  assert.equal(scoped.status, 200)
  assert.ok(scoped.text.includes('ex-0002'), 'Inès, in Web, reads Web\'s expense by read on her own circle')
  assert.ok(scoped.text.includes('ex-0004'), 'and the assembly\'s, the whole org\'s')
  assert.ok(!scoped.text.includes('ex-0003'), 'and not Marketing\'s: no member, she holds no open books')
  assert.equal((await page('/expenses/ex-0003', ines)).status, 404, 'Marketing\'s expense is none to her')
  assert.deepEqual(await reading(ines, `SELECT id FROM expense.expense WHERE circle = 'marketing'`), [], 'and a direct query as the app role reads none of Marketing\'s')

  const expenses = await page('/expenses?across=1', chloe)
  for (const id of ['ex-0002', 'ex-0003', 'ex-0004']) {
    assert.ok(expenses.text.includes(id), `Chloé, a member, reads ${id} by open books`)
  }
  assert.equal((await page('/expenses/ex-0002', chloe)).status, 200, 'Web\'s expense among them')
  assert.equal((await page('/expenses/ex-0002', camille)).status, 200, 'the manager, approving every circle\'s expenses, reads it')

  const pay = await page('/payslips', chloe)
  assert.ok(pay.text.includes(`2026-09~${chloe}`) && !pay.text.includes(`~${yusuf}`), 'she reads her own pay and not Yusuf\'s')
  assert.deepEqual(await reading(chloe, 'SELECT member FROM payslip.payslip WHERE member = $1', [yusuf]), [], 'a direct query as the app role for Yusuf\'s pay returns no row')
  assert.deepEqual(await reading(chloe, 'SELECT member FROM payslip.salary WHERE member <> $1', [chloe]), [], 'nor for anyone\'s salary but hers: read opens no pay')

  const sql = `SELECT id, amount FROM account_transaction.statement('balance', NULL, '2026-09-30') ORDER BY n`
  for (const member of [chloe, lea, yusuf]) {
    assert.deepEqual(await reading(member, sql), await reading(julien, sql), `${member} reads the year's accounts whole`)
  }

  // Time reads by the scope of the mandate that approves it: Web's lead
  // approves Web's alone, so reads Web's alone beside their own.
  const time = await reading(yusuf, 'SELECT DISTINCT circle FROM timesheet.entry WHERE member <> $1 ORDER BY circle', [yusuf])
  assert.deepEqual(time, [{ circle: 'web' }], 'Yusuf reads his circle\'s time and no other\'s')
  const everyone = await reading(julien, 'SELECT DISTINCT circle FROM timesheet.entry ORDER BY circle')
  assert.ok(everyone.length > 1, 'the Treasurer, approving everyone\'s, reads every circle\'s')
})

test('a saved report reads for whoever runs it: Inès reads Web\'s and the assembly\'s expenses through it, and Paul, whose seat went, none', async () => {
  const definition = { from: { e: 'expense.expenses' }, fields: ['e.id', 'e.circle'], order: ['e.id'] }
  const saved = await single(saves, analytics.analytics)({ id: 'expenses-by-id', title: 'Expenses by id', caption: '', definition }, { db: reader(app, chloe), actor: chloe, sign: sign(chloe) })
  assert.equal(saved.state, 'settled', saved.state === 'refused' ? saved.reason : '')

  const hers = await page('/reports/expenses-by-id', chloe)
  assert.equal(hers.status, 200)
  // The report shows its first rows only, and the generated years fill them: the fixture's own are read through the port.
  const run = async (actor: string) => (await custom(scoped(analytics.analytics, reader(app, actor)), definition)).custom.result.rows
  const ids = async (actor: string) => (await run(actor)).map((r) => String(r['e.id']))
  const hersIds = await ids(chloe)
  for (const id of ['ex-0001', 'ex-0002', 'ex-0003', 'ex-0004']) {
    assert.ok(hersIds.includes(id), `Chloé, a member, reads ${id} through her report by open books`)
  }
  const web = await page('/reports/expenses-by-id', ines)
  assert.equal(web.status, 200)
  const webIds = await ids(ines)
  assert.ok(webIds.includes('ex-0002') && webIds.includes('ex-0004'), 'Inès reads Web\'s and the assembly\'s through Chloé\'s report')
  assert.ok(!webIds.includes('ex-0001') && !webIds.includes('ex-0003'), 'and not Brand\'s or Marketing\'s, as on the expenses\' page')
  // Paul exited, and his seat in the assembly went with his device: the
  // port the server hands a page, run as him, reads none of it.
  assert.deepEqual(await run(paul), [], 'Paul, whose seat in the assembly went when he exited, reads none')
  assert.ok((await run(chloe)).length >= 4, 'where Chloé reads every one')
})

test('a worker reads their own capital account and its lines, and no colleague\'s; finance reads every one', async () => {
  // Camille's capital account is 101301 and Chloé's 101310.
  const accounts = await page('/accounts', chloe)
  assert.ok(accounts.text.includes('101310'), 'Chloé reads her capital account')
  assert.ok(!accounts.text.includes('101301'), 'and not Camille\'s')
  assert.ok(accounts.text.includes('Bank —'), 'the org\'s own accounts are every member\'s')
  assert.ok(accounts.text.includes('trial balance agrees'), 'and the whole trial balance agrees for her, as it does')
  assert.ok(!(await page(`/people/${camille}?tab=membership`, chloe)).text.includes('101301'), 'Camille\'s page shows her no capital of Camille\'s')

  // The opening balances carry every member's capital: Chloé reads the
  // entry and its lines on the org's own accounts and on her own.
  const opening = await page('/journal/je-0001', chloe)
  assert.equal(opening.status, 200)
  assert.ok(opening.text.includes('101310') && !opening.text.includes('101301'))

  const books = await page('/accounts', julien)
  assert.ok(books.text.includes('101301') && books.text.includes('101310'), 'Julien reads every capital account')
  assert.ok((await page('/journal/je-0001', julien)).text.includes('101301'))
})

test('what sums the whole is the same whoever reads it: the statements, an entry\'s amount, a share of the surplus', async () => {
  const sql = `SELECT id, amount FROM account_transaction.statement('balance', NULL, '2026-09-30') ORDER BY n`
  assert.deepEqual(await reading(chloe, sql), await reading(julien, sql))
  const equity = (await reading(chloe, sql)).find((r) => r.id === 'capital')
  assert.ok(equity && Number(equity.amount) > 0, 'the capital rubric sums every member\'s capital for Chloé too')

  const amount = `SELECT transaction.amount('je-0001') AS a`
  assert.deepEqual(await reading(chloe, amount), await reading(julien, amount), 'the opening entry\'s amount counts the lines she may not read')

  // What each project invoiced sums every invoice on it, read through the
  // port whole by whoever reads it, since an invoice's net is no person's;
  // its burn and its spending are read through the port too, each cell
  // whole to whoever reads every row in it.
  const invoiced = async (actor: string) =>
    (
      await scoped(analytics.analytics, reader(app, actor)).run({
        from: { i: 'invoice_project.invoiced' },
        fields: ['i.project', 'i.currency', 'i.net'],
        order: ['i.project', 'i.currency'],
      })
    ).rows
  const whole = await invoiced(julien)
  assert.ok(whole.length > 0, 'Julien reads what each project invoiced')
  for (const member of [chloe, ines]) {
    assert.deepEqual(await invoiced(member), whole, `${member} reads what each project invoiced as Julien does`)
  }

  // The 2025 surplus, not yet approved: what its work share would give
  // each worker by pay.
  const shares = `SELECT member, amount FROM payslip_returns.work_share WHERE distribution = '2025' ORDER BY member`
  const everyone = await reading(julien, shares)
  assert.equal(everyone.length, 10, 'Julien, who distributes the surplus, reads every worker\'s share')
  assert.deepEqual(await reading(chloe, shares), everyone.filter((s) => s.member === chloe), 'Chloé reads her own, the same as Julien reads it')
})

test('a function reading as its owner keeps its rows to whoever reads them: Inès, in Web and no member, and Paul, who left, read nothing of another\'s', async () => {
  // A share that needs the whole to divide: each worker's part of the 2025
  // surplus, by pay and by time.
  for (const fn of ['payslip_returns.division', 'returns_timesheet.division']) {
    const sql = `SELECT DISTINCT worker FROM ${fn}('2025') ORDER BY worker`
    for (const member of [ines, paul]) {
      const read = (await reading(member, sql)).map((r) => r.worker)
      assert.ok(read.every((w) => w === member), `${member} reads through ${fn} no part but their own: ${read.join(', ')}`)
    }
    const own = (await reading(chloe, sql)).map((r) => r.worker)
    assert.ok(own.every((w) => w === chloe), `Chloé, holding no power over pay, reads through ${fn} her own part alone`)
  }
  const pay = await reading(julien, `SELECT DISTINCT worker FROM payslip_returns.division('2025')`)
  assert.equal(pay.length, 10, 'Julien, who distributes the surplus, reads every worker\'s part by pay')

  // A motion's count, of Coordination's open motion on the rate card.
  const tally = `SELECT passes, counted, given, quorate FROM motion.tally('m-2026-011')`
  for (const member of [ines, paul]) {
    assert.deepEqual(await reading(member, tally), [{ passes: null, counted: null, given: null, quorate: null }], `${member} reads no count of Coordination's motion`)
    assert.deepEqual(await reading(member, `SELECT id FROM motion.motion WHERE id = 'm-2026-011'`), [], 'as they read no motion of it')
  }
  const [counted] = await reading(chloe, tally)
  assert.ok(Number(counted.counted) > 0, 'Chloé, a member, reads it by open books')

  // The motion that moves to admit someone: to whom it names, and to the
  // readers of its circle's motions.
  const admitting = `SELECT member, motion FROM employment_membership_motion.admitting()`
  assert.deepEqual(await reading(ines, admitting), [{ member: ines, motion: 'm-2026-012' }], 'Inès, seated in no assembly, reads the motion to admit her, and no one else\'s')
  assert.deepEqual(await reading(paul, admitting), [], 'Paul reads none')

  // Who a distributed split credits: none to whoever reads no distribution.
  for (const member of [ines, paul]) {
    assert.deepEqual(await reading(member, `SELECT member FROM account_membership_returns_transaction.employable('2025')`), [])
  }
  await app.query(`SELECT set_config('cella.actor', '', false)`)
})

test('a view the app reads reads as its reader: Inès, in Web and no member, and Paul, who left, read nothing through one of a record another circle owns', async () => {
  // An expense's claim: who claimed it and who decided it.
  const claims = async (member: string) => (await reading(member, "SELECT expense FROM expense_membership.claim WHERE expense < 'ex-1000' ORDER BY expense")).map((r) => r.expense)
  // Tools' breadth: ex-0011, ex-0014 and ex-0015 are all its.
  assert.deepEqual(await claims(ines), ['ex-0002', 'ex-0004', 'ex-0010', 'ex-0011', 'ex-0014', 'ex-0015'], 'Inès reads the claims on the expenses of Web, Care, Tools and the assembly, and not Brand\'s or Marketing\'s')
  assert.deepEqual(await claims(paul), [], 'Paul reads none')
  assert.deepEqual(
    await claims(chloe),
    ['ex-0001', 'ex-0002', 'ex-0003', 'ex-0004', 'ex-0005', 'ex-0006', 'ex-0007', 'ex-0008', 'ex-0009', 'ex-0010', 'ex-0011', 'ex-0012', 'ex-0013', 'ex-0014', 'ex-0015'],
    'Chloé, a member, reads every one by open books',
  )

  // A document's adoption: Coordination's rate card, adopted by its motion.
  const adoption = `SELECT motion, version, hash FROM document_motion.adoption WHERE motion = 'm-2026-011'`
  for (const member of [ines, paul]) {
    assert.deepEqual(await reading(member, adoption), [], `${member} reads neither the version nor the hash Coordination's motion adopts`)
  }
  assert.equal((await reading(chloe, adoption)).length, 1, 'where Chloé reads it')

  // What a motion of Coordination's carries, read through each view over
  // its actions.
  for (const view of ['motion.circle_action', 'membership_motion.action', 'membership_motion.seating', 'motion_returns.approval']) {
    assert.deepEqual(await reading(ines, `SELECT motion FROM ${view} WHERE motion = 'm-2026-011'`), [], `Inès reads nothing of Coordination's motion through ${view}`)
  }

  // Every other view the app reads as its reader: Paul reads no circle's
  // records through any, only his own path and the reports every scope is
  // drawn with.
  const views = [
    'bill.taxed', 'contact_invoice.standing', 'document.adopted', 'document_membership.texts', 'document_motion.adoption',
    'employment_membership_motion.admission', 'expense_membership.claim', 'invoice.standing', 'invoice.taxed',
    'meeting_membership.quorum', 'meeting_membership.roll', 'membership_motion.action', 'membership_motion.mention',
    'membership_motion.seating', 'membership_project.pot', 'motion.circle_action', 'motion_returns.approval',
    'project.progress', 'project_task.count', 'project_task.tasks',
  ]
  for (const view of views) {
    assert.deepEqual(await reading(paul, `SELECT * FROM ${view}`), [], `Paul reads nothing through ${view}`)
  }
  assert.deepEqual((await reading(paul, 'SELECT address FROM employment_membership.path')).map((r) => r.address), [paul], 'Paul reads his own path alone')
  assert.deepEqual(await reading(paul, `SELECT id FROM report.listed WHERE kind = 'custom'`), [], 'and no report a member saved')
  await app.query(`SELECT set_config('cella.actor', '', false)`)
})

test('every view the app role may read reads as its reader, or is declared shared: the five that sum the whole or keep their rows by their reader\'s test', async () => {
  // Read from the database the migrations made, whatever made or granted
  // a view: a core's, a slice's, a grant on all a schema's tables.
  const { rows } = await su.query<{ view: string; comment: string | null }>(
    `SELECT n.nspname || '.' || c.relname AS view, obj_description(c.oid, 'pg_class') AS comment
     FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE c.relkind IN ('v', 'm') AND n.nspname NOT IN ('pg_catalog', 'information_schema')
       AND has_table_privilege('cella_app', c.oid, 'SELECT')
       AND NOT coalesce(c.reloptions && ARRAY['security_invoker=true', 'security_invoker=on', 'security_invoker=1'], false)
     ORDER BY 1`,
  )
  for (const r of rows) {
    assert.match(r.comment ?? '', /^audience: shared(?: by [^:]+)?: \S/, `${r.view} reads as its owner and is not declared shared`)
  }
  assert.deepEqual(
    rows.map((r) => r.view),
    [
      'account.report', 'account_membership.capital',
    ],
    'the statements\' spans and a member\'s capital: a worker\'s two shares of the surplus read as their reader, through functions that read as their owner and keep each share to its readers, and a project\'s invoicing is its contract\'s, read through the port',
  )
})

test('a query written in SQL reads as its reader: Inès reads the tasks of Web\'s project and none of Marketing\'s, Chloé both by open books, in the order the project\'s page lists them, and Paul nothing of the org\'s through any query, only his own', async () => {
  const tasks = queried('project-task', 'tasks')
  assert.ok(tasks, 'the graft declares a project\'s tasks as a query')
  const through = async (actor: string, project: string) => {
    await app.query(`SELECT set_config('cella.actor', $1, false)`, [actor])
    return (await ask(app, tasks, { project })).map((t) => (t as { id: string }).id)
  }
  // What each project's page listed before the query, read whole.
  const listed = async (project: string, circles: string[] | null = null) =>
    (
      await su.query<{ id: string }>(
        `SELECT t.id FROM project_task.filing f JOIN task.task t ON t.id = f.task
         WHERE f.project = $1 AND ($2::text[] IS NULL OR t.circle = ANY ($2))
         ORDER BY t.status = 'done', array_position(ARRAY['urgent', 'high', 'normal', 'low'], t.priority), t.due NULLS LAST, t.id`,
        [project, circles],
      )
    ).rows.map((r) => r.id)

  const web = await through(ines, 'halles-shop')
  assert.ok(web.includes('t-6'), 'Inès, in Web, reads the tasks of Web\'s shop')
  assert.deepEqual(web, await listed('halles-shop', ['web', 'ag']), 'those of her circle and the assembly\'s, in the page\'s order')
  assert.ok((await listed('nuvola-retainer')).length > 0, 'Marketing\'s retainer has tasks')
  assert.deepEqual(await through(ines, 'nuvola-retainer'), [], 'and she reads none of Marketing\'s, through the query as on the tasks\' page')
  for (const project of ['halles-shop', 'nuvola-retainer']) {
    assert.deepEqual(await through(chloe, project), await listed(project), `Chloé, a member in Marketing, reads every task of ${project} by open books, in the page's order`)
  }

  // Every query a slice declares, read whole as Paul, who left, but those
  // its analytical contract publishes, which read as their owner and only
  // through the port (analytics-shell.test.ts): nothing of the org's,
  // only what its feat's row-level policies give him as his own, his
  // membership, his employment, whole and as a command loads it, and his
  // contract, his vote, his time, his
  // capital account, his salaries, his payslips and their runs, the rights
  // he holds as every person and no mandate, and the registries every
  // reader reads alike, the statements' rubrics and the procedures a
  // motion follows. Each column is quoted, as a query may
  // name one Postgres reserves, as the terms' `from`.
  const months = new Set((await su.query<{ month: string }>('SELECT DISTINCT month FROM payslip.payslip WHERE member = $1', [paul])).rows.map((r) => r.month))
  const read = (q: Query) => `SELECT ${q.columns.map((c) => `"${c}"`).join(', ')} FROM ${q.view}`
  const his = (column: string, what: string) => async (rows: Record<string, unknown>[]) => {
    assert.ok(rows.length > 0 && rows.every((r) => r[column] === paul), `Paul reads his own ${what}, and no other`)
  }
  const ran = (what: string) => async (rows: Record<string, unknown>[]) => {
    assert.ok(rows.length > 0 && rows.every((r) => months.has(r.month as string)), `and the ${what} of his payslips alone`)
  }
  const alike = (what: string) => async (rows: Record<string, unknown>[], q: Query) => {
    assert.deepEqual(rows, (await su.query(read(q))).rows, `and ${what}, as every reader reads them`)
  }
  const rights = async (rows: Record<string, unknown>[]) => {
    assert.ok(rows.length > 0 && rows.every((r) => r.mandate === null && r.law !== null), 'Paul reads his legal mandates, and no mandate')
    const powers = rows.map((r) => r.power as string)
    const held = await su.query<{ held: boolean }>(
      'SELECT bool_and(EXISTS (SELECT FROM circle_person.lawful($1, cella.verdict_date()) l WHERE l.power = p)) AS held FROM unnest($2::text[]) p',
      [paul, powers],
    )
    assert.ok(held.rows[0].held, `each a legal mandate he holds: ${powers.join(', ')}`)
  }
  const own: Record<string, (rows: Record<string, unknown>[], q: Query) => Promise<void>> = {
    'membership.roster': his('address', 'membership'),
    'membership.powers': rights,
    'employment.staff': his('address', 'employment'),
    'employment.contracts': his('address', 'contract'),
    'employment.readable': his('address', 'worker'),
    'motion.votes': his('member', 'vote'),
    'timesheet.logged': his('member', 'time entries'),
    'timesheet.periods': his('member', 'months of time'),
    'timesheet.sheet': his('member', 'timesheets'),
    'account.accounts': his('holder', 'capital account'),
    'payslip.salaries': his('member', 'salaries'),
    'payslip.slips': his('member', 'payslips'),
    'payslip.booked': his('member', 'payslips as the books post them'),
    'payslip.schedule': ran('runs'),
    'payslip.runs': ran('runs as the books post them'),
    'account.sheets': alike('the rubrics'),
    'motion.followed': alike('the procedures'),
  }
  const declared = slices.flatMap((s) => Object.values(s.queries ?? {})).filter((q) => !q.published)
  assert.ok(declared.length > 0)
  for (const q of declared) {
    await app.query(`SELECT set_config('cella.actor', $1, false)`, [paul])
    const rows = (await app.query(read(q))).rows
    await (own[q.view] ?? (async () => assert.deepEqual(rows, [], `Paul reads nothing through ${q.view}`)))(rows, q)
  }
  await assert.rejects(ask(app, tasks, {}), Unfit, 'an argument naming no project is refused before it reads')
  await assert.rejects(ask(app, tasks, { project: 'halles-shop', circle: 'web' }), Unfit, 'and one naming what the query does not take')
  await app.query(`SELECT set_config('cella.actor', '', false)`)
})

test('through the reads the shell composes, a reader who sees a motion but not the version it adopts reads neither its id nor its hash, and one who may not read an expense reads neither it nor whose it is', async () => {
  // The assembly proposes adopting Coordination's rate card: Inès, in Web
  // and no member, reads the assembly's motion and not Coordination's
  // document.
  const version = 'rate-card-2027@2'
  const proposed = await propose(
    { circle: 'ag', title: 'The assembly adopts the rate card', procedure: 'consent', deadline: '2026-12-31', body: '', actions: [{ kind: 'adopt', args: { version } }] },
    { db: reader(app, camille), actor: camille, sign: sign(camille) },
  )
  assert.equal(proposed.state, 'settled', proposed.state === 'refused' ? proposed.reason : '')
  const motion = (proposed as { value: { motion: string } }).value.motion
  const hash = (await su.query<{ hash: string }>(`SELECT encode(hash, 'hex') AS hash FROM document.version WHERE id = $1`, [version])).rows[0].hash
  assert.deepEqual(await reading(ines, 'SELECT id FROM motion.motion WHERE id = $1', [motion]), [{ id: motion }], 'Inès reads the assembly\'s motion')
  assert.deepEqual(await reading(ines, 'SELECT id FROM document.version WHERE id = $1', [version]), [], 'and not the version it adopts')

  for (const member of [ines, paul]) {
    const db = reader(app, member)
    assert.deepEqual(await asked(db, 'motion', [motion]), [[]], `${member} reads nothing the motion adopts from the adoption's driver`)
    assert.deepEqual((await adoptions.extends!.motions.item!(db, motion, member) as { adopting: unknown[] }).adopting, [], `nor from what it composes into the motion's page`)
    assert.deepEqual((await onDocument(db, ['rate-card-2027'])).map((d) => d.asked), [[]], 'nor into the document\'s')
  }
  const shown = await page(`/motions/${motion}`, ines)
  assert.equal(shown.status, 200, 'Inès opens the motion')
  assert.ok(!shown.text.includes(hash.slice(0, 16)), 'and reads no hash of the version it adopts on its page')
  const [chloes] = await asked(reader(app, chloe), 'motion', [motion])
  assert.deepEqual(chloes.map((a) => [a.version, a.hash]), [[version, hash]], 'where Chloé, who reads the document, reads both')
  assert.ok((await page(`/motions/${motion}`, chloe)).text.includes(hash.slice(0, 16)), 'and its hash on the motion\'s page')

  // An expense's claim: Brand's ex-0001 and Marketing's ex-0003 are none
  // of Inès's, nor any of Paul's, who left.
  const names = (await su.query<{ name: string }>(
    `SELECT p.name FROM expense.expense e JOIN person.person p ON p.address = e.member WHERE e.id IN ('ex-0001', 'ex-0003')`,
  )).rows.map((r) => r.name)
  assert.equal(names.length, 2)
  for (const [member, reads] of [[ines, ['ex-0002', 'ex-0004', 'ex-0010', 'ex-0011', 'ex-0014', 'ex-0015']], [paul, []]] as const) {
    const db = reader(app, member)
    assert.deepEqual(await claim(db, ['ex-0001', 'ex-0003']), [null, null], `${member} reads no claim on ex-0001 or ex-0003 from the claim's driver`)
    const listed = (await db.query<{ id: string; name: string; decider_name: string | null }>(`${claims} ORDER BY id`)).rows
    assert.deepEqual(listed.map((r) => r.id).filter((id) => id < 'ex-1000'), [...reads], `${member} reads the claims of the expenses they read alone, as the expenses' list composes them`)
    for (const r of listed) {
      assert.ok(!names.includes(r.name) && !names.includes(r.decider_name ?? ''), `and no claimant's or decider's name of another's`)
    }
  }
  await app.query(`SELECT set_config('cella.actor', '', false)`)
})

test('the log\'s form and the vault are closed to the app; an entry opens to the person it is about, never to a colleague', async () => {
  await assert.rejects(reading(lea, 'SELECT form FROM cella.log LIMIT 1'), /permission denied for table log/)
  await assert.rejects(reading(lea, 'SELECT cella.opened(1)'), /permission denied for function opened/)

  await app.query(`SELECT set_config('cella.actor', '', false)`)
  const given = await profile({ person: lea, email: 'lea@bernard.example', phone: '+33 7 00 00 00 01' }, { db: reader(app, lea), actor: lea, sign: sign(lea) })
  assert.equal(given.state, 'settled')
  const n = given.state === 'settled' ? given.entry : 0
  const [mine] = await reading(lea, 'SELECT cella.disclosed($1) AS o', [n])
  assert.equal(mine.o.values.email, 'lea@bernard.example', 'Léa reads her own email back')
  const [theirs] = await reading(chloe, 'SELECT cella.disclosed($1) AS o', [n])
  assert.equal(theirs.o, null, 'Chloé reads none of it')
})

test('a server logging in as the superuser reads as the app role all the same', async () => {
  const url = `postgres://${encodeURIComponent(su.user ?? 'postgres')}@${su.host}:${su.port}/${su.database}`
  await shell.start('2026-10-24', { DATABASE_URL: url })
  const own = await page('/payslips', chloe)
  assert.equal(own.status, 200)
  assert.ok(own.text.includes(`2026-09~${chloe}`) && !own.text.includes(`~${camille}`), 'Chloé reads her own payslips alone')
  assert.ok(!(await page('/accounts', chloe)).text.includes('101301'))
})
