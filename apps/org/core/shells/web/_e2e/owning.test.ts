// Every record names its owning circle, on a seeded Lanterne: each table
// of a feat or a graft holds `circle`, never null, a foreign key into
// core's circles that defaults to the root, or is a registry or a
// graft's link table that names none; Lanterne's records are owned as its fixtures place them, an
// expense spent for Web Web's and one spent for no circle the
// assembly's; and a write names the circle it names, the root where it
// names none, never one that does not exist, nor one that has not
// enabled its feature, as Web once its lead disables its expenses. Run
// by `cella test e2e owning`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import * as expenseApi from '@cella/org-expense/api'
import * as documentApi from '@cella/org-document/api'
import * as circleApi from '@cella/org-circle/api'
import { type Deps, single } from '@cella/org-db'
import { reader, sign } from './lanterne.ts'

// Circle's layout command, called with one item, answering its
// write's outcome.
const enable = single(circleApi.enable)

// Document's commands, each called with one item, answering its write's outcome.
const create = single(documentApi.create)

// Expense's commands, each called with one item, answering its write's outcome.
const capture = single(expenseApi.capture)

const su = new pg.Client()
let app: pg.Client

const camille = 'camille@lanterne.example'
const thomas = 'thomas@lanterne.example'
const yusuf = 'yusuf@lanterne.example'

const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]

before(async () => {
  await su.connect()
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '2026-10-24'`)
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
})

after(async () => {
  await app.end()
  await su.end()
})

// The schemas of the feats and the grafts: every one the migrations
// made but core's, the notary's and the catalog's. Core's blobs are no
// record of their own: an attachment names its record's circle as text,
// since blob migrates before the circles and names none of them.
const slices = `n.nspname NOT IN ('cella', 'vault', 'circle', 'policy', 'analytics', 'blob', 'field', 'migration', 'public', 'information_schema') AND n.nspname NOT LIKE 'pg\\_%'`

test('every table of a feat or a graft names its owning circle, never null, keyed into core\'s circles, or is a registry or a link', async () => {
  const tables = await all<{ table: string; circle: boolean; required: boolean; keyed: boolean; fallback: string | null; registry: boolean; link: boolean }>(
    `SELECT n.nspname || '.' || c.relname AS table,
            a.attname IS NOT NULL AS circle,
            coalesce(a.attnotnull, false) AS required,
            EXISTS (
              SELECT FROM pg_constraint k
              WHERE k.conrelid = c.oid AND k.contype = 'f' AND k.confrelid = 'circle.circle'::regclass AND k.conkey = ARRAY[a.attnum] AND k.convalidated
            ) AS keyed,
            pg_get_expr(d.adbin, d.adrelid) AS fallback,
            coalesce(obj_description(c.oid, 'pg_class') LIKE 'registry: _%', false) AS registry,
            coalesce(obj_description(c.oid, 'pg_class') LIKE 'link: _%', false) AS link
     FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
     LEFT JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'circle' AND NOT a.attisdropped
     LEFT JOIN pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
     WHERE c.relkind IN ('r', 'p') AND NOT c.relispartition AND ${slices}
     ORDER BY 1`,
  )
  assert.ok(tables.length > 80, `${tables.length} tables`)
  const registries = tables.filter((t) => t.registry).map((t) => t.table)
  assert.deepEqual(registries, [
    'account.rubric',
    'circle_person.binding',
    'circle_person.owning',
    'circle_person.standing',
    'circle_person.unbound',
    'motion.ask_guard',
    'motion.carries',
    'motion.cite_guard',
    'motion.cites',
    'motion.party',
    'motion.procedure',
    'motion.puts',
    'motion.stance_power',
    'motion_proposal.method',
    'payslip_transaction.payment_lines',
    'person.rights',
    'report.drawn',
    'returns.division',
    'transaction.journal',
    'transaction.line_check',
  ])
  // A graft's link table names no circle and reads where every end reads
  // (architecture.md, "Link tables").
  const links = tables.filter((t) => t.link)
  assert.deepEqual(links.map((t) => t.table), [
    'bill_transaction.posting',
    'contact_invoice.billing',
    'contact_project.commission',
    'document_meeting.minutes',
    'document_membership.reading',
    'expense_file.receipt',
    'expense_project.rebill',
    'expense_transaction.posting',
    'invoice_project.charge',
    'invoice_transaction.posting',
    'meeting_membership.attendance',
    'meeting_motion.tabled',
    'membership_motion.replaced',
    'membership_project.lead',
    'membership_project.member',
    'membership_task.assignment',
    'motion_proposal.consideration',
    'payslip_transaction.posting',
    'project_task.filing',
    'project_timesheet.booking',
    'returns_transaction.distribution',
  ])
  for (const t of links) {
    assert.equal(t.circle, false, t.table)
  }
  // A setting is keyed by its circle, a generated document names the
  // circle whose policies it reads, and support is never held in the
  // assembly: none falls back to the root.
  const named = new Set(['meeting.setting', 'document.generated', 'circle_person.support_mandate'])
  for (const t of tables.filter((t) => !t.registry && !t.link)) {
    assert.deepEqual([t.table, t.circle, t.required, t.keyed], [t.table, true, true, true])
    assert.equal(t.fallback, named.has(t.table) ? null : 'circle.assembly()', t.table)
  }
})

test('Lanterne\'s records are owned as its fixtures place them', async () => {
  assert.deepEqual(await all("SELECT id, circle FROM expense.expense WHERE id < 'ex-1000' ORDER BY id"), [
    { id: 'ex-0001', circle: 'brand' },
    { id: 'ex-0002', circle: 'web' },
    { id: 'ex-0003', circle: 'marketing' },
    { id: 'ex-0004', circle: 'ag' },
    { id: 'ex-0005', circle: 'coordination' },
    { id: 'ex-0006', circle: 'operations' },
    { id: 'ex-0007', circle: 'marketing' },
    { id: 'ex-0008', circle: 'clients' },
    { id: 'ex-0009', circle: 'hiring' },
    { id: 'ex-0010', circle: 'care' },
    { id: 'ex-0011', circle: 'tools' },
    { id: 'ex-0012', circle: 'operations' },
    { id: 'ex-0013', circle: 'operations' },
    { id: 'ex-0014', circle: 'tools' },
    { id: 'ex-0015', circle: 'tools' },
  ])
  assert.deepEqual(await all("SELECT id, circle FROM bill.bill WHERE id < 'bi-1000' ORDER BY id"), [
    { id: 'bi-0001', circle: 'brand' },
    { id: 'bi-0002', circle: 'ag' },
    { id: 'bi-0003', circle: 'brand' },
    { id: 'bi-0004', circle: 'brand' },
    { id: 'bi-0005', circle: 'operations' },
    { id: 'bi-0006', circle: 'operations' },
    { id: 'bi-0007', circle: 'operations' },
  ])
  // A project's milestones, a meeting's agenda and a motion's stances are
  // in its circle.
  assert.deepEqual(await all(`SELECT DISTINCT p.circle, m.circle AS part FROM project.project p JOIN project.milestone m ON m.project = p.id WHERE p.id = 'clairval-site'`), [
    { circle: 'web', part: 'web' },
  ])
  assert.deepEqual(await all('SELECT count(*)::int AS n FROM meeting.item i JOIN meeting.meeting m ON m.id = i.meeting WHERE i.circle <> m.circle'), [{ n: 0 }])
  assert.deepEqual(await all('SELECT count(*)::int AS n FROM motion.vote v JOIN motion.motion m ON m.id = v.motion WHERE v.circle <> m.circle'), [{ n: 0 }])
  // An invoice is its project's circle's, and its lines and payments too.
  assert.deepEqual(
    await all(`SELECT count(*)::int AS n FROM invoice.invoice i JOIN invoice_project.charge c ON c.invoice = i.id JOIN project.project p ON p.id = c.project WHERE i.circle <> p.circle`),
    [{ n: 0 }],
  )
  for (const part of ['invoice.line', 'invoice.payment']) {
    assert.deepEqual(await all(`SELECT count(*)::int AS n FROM ${part} x JOIN invoice.invoice i ON i.id = x.invoice WHERE x.circle <> i.circle`), [{ n: 0 }], part)
  }
  // The books, pay and membership are the whole coop's.
  for (const table of ['transaction.entry', 'transaction.line', 'payslip.payslip', 'membership.member', 'contact.contact']) {
    assert.deepEqual(await all(`SELECT DISTINCT circle FROM ${table}`), [{ circle: 'ag' }], table)
  }
  // Time is the circle's it is worked for, and a month holds one circle's.
  assert.deepEqual(await all(`SELECT DISTINCT circle FROM timesheet.period WHERE member = 'thomas@lanterne.example'`), [{ circle: 'web' }])
})

test('a write names the circle it names, the root where it names none, and never one that does not exist nor one that has not enabled its feature', async () => {
  // Web enables expenses, as it holds one; with them disabled there by
  // Yusuf, its lead, one spent for it is refused; Tools enables them.
  const off = await enable({ circle: 'web', feature: 'expense', enabled: false }, as(yusuf))
  assert.equal(off.state, 'settled', off.state === 'refused' ? off.reason : off.state)
  const astray = await capture({ member: thomas, day: '2026-10-23', label: 'Train to Clairval', category: '6251', net: 78_55, vat: 7_85, receipt: null, circle: 'web' }, as(thomas))
  assert.match(astray.state === 'refused' ? (astray.reason ?? '') : astray.state, /^expense is not enabled in web, which enables /)
  const train = await capture({ member: thomas, day: '2026-10-23', label: 'Train to Clairval', category: '6251', net: 78_55, vat: 7_85, receipt: null, circle: 'tools' }, as(thomas))
  assert.equal(train.state, 'settled')
  const taxi = await capture({ member: thomas, day: '2026-10-23', label: 'Taxi home', category: '6251', net: 20_00, vat: 2_00, receipt: null }, as(thomas))
  assert.equal(taxi.state, 'settled')
  const owned = async (id: string) => (await all<{ circle: string }>('SELECT circle FROM expense.expense WHERE id = $1', [id]))[0]?.circle
  assert.equal(train.state === 'settled' && (await owned(train.value.expense)), 'tools')
  assert.equal(taxi.state === 'settled' && (await owned(taxi.value.expense)), 'ag')
  // The log commits to the circle each was captured in.
  assert.equal(train.state === 'settled' && train.value.circle, 'tools')
  await assert.rejects(
    capture({ member: thomas, day: '2026-10-23', label: 'Typo', category: '6251', net: 1_00, vat: null, receipt: null, circle: 'wbe' }, as(thomas)),
    /expense_circle_fkey/,
  )

  const brief = await create({ title: 'Brand brief 2027', circle: 'brand', blocks: [{ type: 'paragraph', runs: [{ text: 'What Brand makes next year' }], children: [] }] }, as(camille))
  assert.equal(brief.state, 'settled')
  assert.deepEqual(await all(`SELECT d.circle, u.circle AS part FROM document.document d JOIN document.update u ON u.document = d.id WHERE d.id = 'brand-brief-2027'`), [
    { circle: 'brand', part: 'brand' },
  ])
})
