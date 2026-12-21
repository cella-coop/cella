// The analytics shell and its port on a seeded Lanterne: `cella analytics`
// starts a DuckDB server on the test database, read-only as
// cella_analytics; the port's catalog is the views the slices publish; a
// report joins them in the shell and reconciles with what the slices
// say, stamped with the log's head on the snapshot it read, which a write
// landing meanwhile does not move; and the port refuses every report
// that reads past the catalog, before the shell sees it. The catalog is
// the queries the slices publish, declared once, which the web shell
// serves through the port as their reader reads them there; a custom
// field's value joins its record there, read only where its record is.
// Run by `cella test` on a fresh database.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { DuckDBInstance } from '@duckdb/node-api'
import { check, compile, Invalid, type Analytics, type Catalog, type Report } from '@cella/org-analytics'
import { scoped, shell } from '@cella/org-analytics/api'
import * as personApi from '@cella/org-person/api'
import * as fieldApi from '@cella/org-field/api'
import { ask, single, type Deps, type Query } from '@cella/org-db'
import { reader, sign } from './lanterne.ts'
import { own } from './port.ts'
import { queried, slices } from '../src/lib/server/slices.ts'
import { published } from '../src/lib/server/published.ts'

// Person's commands, each called with one item, answering its write's outcome.
const profile = single(personApi.profile)
// Field's, a define and a fill, each called with one item.
const define = single(fieldApi.define)
const fill = single(fieldApi.fillValue)

const repo = new URL('../../../../../../', import.meta.url).pathname
const bin = process.env.CELLA_BIN ?? 'cella'
const db = process.env.PGDATABASE ?? 'cella'
// A port of its own, apart from the dev shell's and the run's others.
const port = own(10)
const url = `quack:127.0.0.1:${port}`
const extensions = process.env.CELLA_DUCKDB_EXTENSIONS ?? ''
const cella = (...args: string[]) => spawnSync(bin, [...args, '--port', port], { cwd: repo, encoding: 'utf8' })

const su = new pg.Client()
let app: pg.Client
let analytics: Analytics & { close: () => void }
let catalog: Catalog
// The port as Camille, a member who reads every circle by open books.
let camilles: Analytics
const hugo = 'hugo@lanterne.example'
const camille = 'camille@lanterne.example'
const ines = 'ines@lanterne.example'
const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })

before(async () => {
  await su.connect()
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
  execFileSync(bin, ['analytics', 'stop', '--port', port], { cwd: repo })
  execFileSync(bin, ['analytics', 'start', '--db', db, '--port', port], { cwd: repo })
  const token = readFileSync(join(repo, '.data/analytics', port, 'token'), 'utf8')
  analytics = await shell({ url, token, extensions })
  catalog = await analytics.catalog()
  camilles = scoped(analytics, reader(app, camille))
})

after(async () => {
  analytics?.close()
  execFileSync(bin, ['analytics', 'stop', '--port', port], { cwd: repo })
  await app.end()
  await su.end()
})

const rows = async <R>(sql: string) => (await su.query(sql)).rows as R[]

test('cella analytics runs the shell read-only, as cella_analytics, and nothing outside the views', () => {
  const status = cella('analytics', 'status')
  assert.equal(status.status, 0)
  assert.match(status.stdout, new RegExp(`running on ${url}`))
  const who = cella('analytics', 'query', '--json', "SELECT * FROM postgres_query('scope', 'SELECT current_user::text AS role')")
  assert.equal(who.status, 0, who.stderr)
  assert.deepEqual(JSON.parse(who.stdout), [{ role: 'cella_analytics' }])
  const refused: [string, RegExp][] = [
    ['CREATE TABLE scope.project.x (a int)', /read-only/],
    ["SELECT * FROM read_csv('/etc/passwd')", /disabled by configuration/],
    [`ATTACH 'dbname=${db} user=postgres' AS su (TYPE postgres)`, /disabled through configuration/],
    ['SET lock_configuration = false', /locked/],
    ['SELECT count(*) FROM scope.transaction.line', /permission denied/],
    ["SELECT * FROM postgres_query('scope', 'SELECT n FROM cella.log')", /permission denied/],
  ]
  for (const [sql, why] of refused) {
    const r = cella('analytics', 'query', sql)
    assert.notEqual(r.status, 0, sql)
    assert.match(r.stdout + r.stderr, why, sql)
  }
})

test('a running shell is reused on the database it attaches and refused for any other, untouched', () => {
  const pid = () => readFileSync(join(repo, '.data/analytics', port, 'pid'), 'utf8')
  const before = pid()
  const status = cella('analytics', 'status')
  assert.match(status.stdout, new RegExp(`attaching .*dbname=${db} `))
  const again = cella('analytics', 'start', '--db', db)
  assert.equal(again.status, 0, again.stderr)
  assert.match(again.stdout, /runs already/)
  const other = cella('analytics', 'start', '--db', `${db}_other`)
  assert.notEqual(other.status, 0)
  assert.match(other.stderr, new RegExp(`on ${url} .*attaches .*dbname=${db} .*not .*dbname=${db}_other .*analytics stop --port ${port}.*another --port`))
  const elsewhere = cella('analytics', 'start', '--url', 'postgresql://cella_analytics:s3cret@db.example/scope')
  assert.notEqual(elsewhere.status, 0)
  assert.match(elsewhere.stderr, /not postgresql:\/\/cella_analytics@db\.example\/scope/)
  assert.ok(!elsewhere.stderr.includes('s3cret'), 'a refusal never says a password')
  assert.equal(pid(), before)
  assert.equal(cella('analytics', 'status').status, 0)
})

test('the catalog is the views the slices publish, with their plain types, personal columns and the currency of each amount', async () => {
  const granted = await rows<{ view: string }>(`
    SELECT format('%s.%s', n.nspname, c.relname) AS view FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind = 'v' AND n.nspname <> 'analytics' AND has_table_privilege('cella_analytics', c.oid, 'SELECT')
      AND has_schema_privilege('cella_analytics', n.oid, 'USAGE') AND n.nspname NOT IN ('pg_catalog', 'information_schema')
    ORDER BY 1`)
  assert.deepEqual(Object.keys(catalog).sort(), granted.map((g) => g.view))
  assert.ok(Object.keys(catalog).length >= 50)
  assert.deepEqual(catalog['person.people'], {
    audience: { kind: 'scoped', circle: 'circle', whose: 'address' },
    columns: {
      address: { type: 'text', personal: false, money: null },
      circle: { type: 'text', personal: false, money: null },
      name: { type: 'text', personal: true, money: null },
    },
  })
  assert.deepEqual(catalog['account_transaction.movements'].audience, { kind: 'shared', by: ['code', 'day'] })
  assert.equal(catalog['account_transaction.movements'].columns.debit.type, 'bigint')
  // An amount names the column of its currency, or the base it is held to.
  assert.equal(catalog['invoice.invoices'].columns.net.money, 'currency')
  assert.equal(catalog['invoice.invoices'].columns.currency.type, 'text')
  assert.equal(catalog['account_transaction.movements'].columns.debit.money, 'base')
  assert.ok(!Object.keys(catalog).some((v) => v.startsWith('analytics.')), 'the head stamps a run; no report reads it')
})

test('the catalog is the queries the slices publish, each declared once with its columns and its personal columns', () => {
  const declared = slices.flatMap((s) => Object.values(s.queries ?? {})).filter((q) => q.published)
  const counted = Object.entries(catalog).filter(([, v]) => v.audience.kind === 'contributions')
  assert.ok(counted.length > 0)
  for (const [name, v] of counted) {
    const { floor, drawing } = v.audience as { floor: unknown; drawing: string[] }
    assert.ok(floor, `${name} declares its floor`)
    for (const d of drawing) {
      assert.equal(catalog[d]?.audience.kind, 'contributions', `${name} draws on ${d}, contributions the catalog holds`)
    }
  }
  assert.deepEqual(
    declared.map((q) => q.view).sort(),
    Object.keys(catalog).filter((v) => catalog[v].audience.kind !== 'contributions').sort(),
    'every view the role reads but a contributions view is a published query, and no published query is outside the catalog',
  )
  for (const q of declared) {
    const columns = catalog[q.view].columns
    assert.deepEqual([...q.columns].sort(), Object.keys(columns).sort(), `${q.view} declares every column it shares`)
    assert.deepEqual(
      [...(q.personal ?? [])].sort(),
      Object.keys(columns).filter((c) => columns[c].personal).sort(),
      `${q.view} declares the columns its contract comments personal`,
    )
  }
})

test('the web shell serves a published query through the port, as its reader reads it there, and a connection refuses it', async () => {
  const projects = queried('project', 'projects') as Query
  assert.equal(projects?.published, true, 'the project feat declares its contract\'s view as a query')
  const through = async (actor: string) => {
    const rows = (await published(scoped(analytics, reader(app, actor)), projects, {})) as { id: string; circle: string }[]
    return rows.map((r) => `${r.circle}/${r.id}`).sort()
  }
  const all = (await rows<{ id: string; circle: string }>('SELECT id, circle FROM project.projects')).map((r) => `${r.circle}/${r.id}`).sort()
  const web = await through(ines)
  assert.ok(web.some((p) => p.startsWith('web/')), 'Inès, in Web, reads Web\'s projects')
  assert.ok(!web.some((p) => p.startsWith('marketing/')), 'and none of Marketing\'s')
  assert.deepEqual(web, all.filter((p) => /^(web|care|tools|ag)\//.test(p)), 'only the rows of the circles she reads it in, as the report reads them')
  assert.deepEqual(await through(camille), all, 'Camille reads every circle\'s by open books')

  // A shared view reads whole, by its declared names; a person's name only
  // as its query declares it.
  const people = queried('person', 'people') as Query
  assert.deepEqual(people.personal, ['name'])
  const own = (await published(scoped(analytics, reader(app, hugo)), people, {})) as { address: string; name: string }[]
  assert.ok(own.some((p) => p.address === hugo && 'name' in p), 'Hugo reads his own row, his name with it')
  const months = (await published(analytics, queried('transaction', 'months') as Query, {})) as { month: string }[]
  assert.ok(months.length > 0 && months.every((m) => 'month' in m))

  // Its view reads as its owner, so no reader's connection reads it.
  await assert.rejects(ask(reader(app, ines), projects, {}), /project.projects is published .* read through the analytics port/)
})

// Web's estimate, which Yusuf defines and Léa fills on a task of Web's,
// and Brand's print budget, which Hugo defines and Sofia fills on one of
// Brand's: a report joins each value to its task by the record's id, and
// reads it only where its reader reads that task, by task's own read,
// as the web shell serves field's published query too.
test('a report joins Web\'s estimate to its tasks, each value read only where its reader reads the task it is on', async () => {
  const fieldOf = async (name: string, circle: string) =>
    (await rows<{ id: string }>(`SELECT id FROM field.field WHERE name = '${name}' AND circle = '${circle}' ORDER BY length(id) DESC, id DESC LIMIT 1`))[0].id
  const settled = (out: { state: string; reason?: string }) => assert.equal(out.state, 'settled', out.reason)
  settled(await define({ circle: 'web', kind: 'tasks', name: 'Estimate', type: 'number' }, as('yusuf@lanterne.example')))
  const estimate = await fieldOf('Estimate', 'web')
  settled(await fill({ field: estimate, record: 'tasks/t-1', value: 3 }, as('lea@lanterne.example')))
  settled(await define({ circle: 'brand', kind: 'tasks', name: 'Print budget', type: 'money' }, as(hugo)))
  const budget = await fieldOf('Print budget', 'brand')
  settled(await fill({ field: budget, record: 'tasks/t-1001', value: { amount: 120000, currency: 'EUR' } }, as('sofia@lanterne.example')))

  assert.deepEqual(catalog['field.values'].audience, { kind: 'scoped', circle: 'circle', whose: null, read: 'feat' })
  assert.equal(catalog['field.values'].columns.amount.money, 'currency')
  const estimates = (actor: string) =>
    scoped(analytics, reader(app, actor)).run({
      from: { t: 'task.tasks', v: 'field.values' },
      join: [['v.record', 't.id']],
      fields: ['t.id', 'v.name', 'v.number', 'v.amount', 'v.currency'],
      order: ['t.id', 'v.name'],
    })
  // A number reads as a number, or as its digits where DuckDB keeps it exact.
  const seen = async (actor: string) =>
    (await estimates(actor)).rows.map((r) => [r['t.id'], r['v.name'], r['v.number'] === null ? null : Number(r['v.number']), r['v.amount'], r['v.currency']])
  assert.deepEqual(await seen(ines), [['t-1', 'Estimate', 3, null, null]], 'Inès, in Web, reads Web\'s estimate joined to its task, and nothing of Brand\'s budget')
  assert.deepEqual(await seen(camille), [['t-1', 'Estimate', 3, null, null], ['t-1001', 'Print budget', null, 120000, 'EUR']], 'Camille reads both, by open books')

  // The view alone, unjoined, is read by each value's own task: Inès reads
  // Web's estimate and no value of a task of Brand's.
  const values = queried('field', 'values') as Query
  const through = (await published(scoped(analytics, reader(app, ines)), values, {})) as { ref: string; feat: string; circle: string }[]
  assert.deepEqual(through.map((v) => [v.ref, v.feat, v.circle]), [['tasks/t-1', 'task', 'web']])
  await assert.rejects(ask(reader(app, ines), values, {}), /field.values is published .* read through the analytics port/)
})

test('a report joins slices in the shell and reconciles with the books to the cent, stamped with the head', async () => {
  const [head] = await rows<{ n: string; hash: string }>(`SELECT n::text, encode(hash, 'hex') AS hash FROM cella.head`)
  const books = await analytics.run({
    from: { m: 'account_transaction.movements' },
    measures: { debit: { fn: 'sum', of: 'm.debit' }, credit: { fn: 'sum', of: 'm.credit' }, lines: { fn: 'count' } },
  })
  assert.deepEqual(books.head, { n: Number(head.n), hash: head.hash })
  const [sums] = await rows<{ debit: string; credit: string }>(`SELECT sum(debit)::text AS debit, sum(credit)::text AS credit FROM account_transaction.movements`)
  assert.equal(String(books.rows[0].debit), sums.debit)
  assert.equal(String(books.rows[0].credit), sums.credit)
  assert.equal(books.rows[0].debit, books.rows[0].credit, 'the books balance')

  const time = await camilles.run({
    from: { p: 'project.projects', m: 'project_timesheet.months' },
    join: [['m.project', 'p.id']],
    fields: ['p.title'],
    measures: { minutes: { fn: 'sum', of: 'm.minutes' } },
    where: [{ field: 'p.archived', op: 'null' }],
    order: ['-minutes', 'p.title'],
  })
  const expected = await rows<{ title: string; minutes: string }>(`
    SELECT p.title, sum(m.minutes)::text AS minutes FROM project.projects p JOIN project_timesheet.months m ON m.project = p.id
    WHERE p.archived IS NULL GROUP BY p.title ORDER BY sum(m.minutes) DESC, p.title`)
  assert.ok(expected.length > 0)
  assert.deepEqual(time.rows.map((r) => [r['p.title'], String(r.minutes)]), expected.map((r) => [r.title, r.minutes]))
  assert.equal(time.more, false)

  const two = await camilles.run({ from: { p: 'project.projects' }, fields: ['p.title'], order: ['p.title'], limit: 2 })
  assert.equal(two.rows.length, 2)
  assert.equal(two.more, true)
  // A value is a literal of its column's type, never SQL.
  const odd = await camilles.run({ from: { p: 'project.projects' }, fields: ['p.title'], where: [{ field: 'p.title', op: '=', value: "x' OR '1'='1" }] })
  assert.deepEqual(odd.rows, [])
  const runs = await Promise.all([1, 2, 3, 4, 5].map(() => camilles.run({ from: { p: 'project.projects' }, measures: { n: { fn: 'count' } } })))
  assert.ok(runs.every((r) => r.rows[0].n === runs[0].rows[0].n && r.head.n === Number(head.n)))
})

test('a run reads one snapshot: a write landing meanwhile moves neither its rows nor its head', async () => {
  const instance = await DuckDBInstance.create(':memory:')
  const c = await instance.connect()
  const [{ v, p }] = (await c.runAndReadAll('SELECT version() AS v, (SELECT platform FROM pragma_platform()) AS p')).getRowObjectsJson() as { v: string; p: string }[]
  for (const ext of ['httpfs', 'quack']) {
    await c.run(`LOAD '${join(extensions, v, p, `${ext}.duckdb_extension`)}'`)
  }
  const token = readFileSync(join(repo, '.data/analytics', port, 'token'), 'utf8')
  await c.run(`ATTACH '${url}' AS shell (TYPE quack, TOKEN '${token}', CLIENT_ID '${randomUUID()}')`)
  await c.run('CONNECT shell')
  const read = async () => {
    const [h] = (await c.runAndReadAll('SELECT n FROM scope.analytics.head')).getRowObjectsJson() as { n: string }[]
    const [r] = (await c.runAndReadAll(`SELECT name FROM scope.person.people WHERE address = '${hugo}'`)).getRowObjectsJson() as { name: string }[]
    return { n: Number(h.n), name: r.name }
  }
  await c.run('BEGIN TRANSACTION')
  const before = await read()
  const written = await profile({ person: hugo, name: 'Hugo L. (renamed)' }, as(hugo))
  assert.equal(written.state, 'settled', JSON.stringify(written))
  const [{ n }] = await rows<{ n: string }>('SELECT n::text FROM cella.head')
  assert.equal(Number(n), before.n + 1, 'the write is logged')
  assert.deepEqual(await read(), before, 'the snapshot holds')
  await c.run('COMMIT')
  assert.deepEqual(await read(), { n: before.n + 1, name: 'Hugo L. (renamed)' })
  await c.run('DISCONNECT')
  c.closeSync()
  instance.closeSync()
  const after = await camilles.run({ from: { x: 'person.people' }, fields: ['x.name'], where: [{ field: 'x.address', op: '=', value: hugo }], personal: ['x.name'] })
  assert.equal(after.head.n, before.n + 1)
  assert.deepEqual(after.rows, [{ 'x.name': 'Hugo L. (renamed)' }])
})

test('the port refuses a report that reads past the catalog, with every reason, before the shell sees it', async () => {
  const shown = Object.entries(catalog).flatMap(([view, v]) => Object.entries(v.columns).filter(([, c]) => c.type === 'jsonb' || c.type === 'text[]').map(([col]) => [view, col]))[0]
  const bad: [Report, RegExp][] = [
    [{ from: {}, fields: [] }, /at least one view/],
    [{ from: { l: 'transaction.line' }, fields: ['l.amount'] }, /transaction.line is no view the slices publish/],
    [{ from: { h: 'analytics.head' }, fields: ['h.n'] }, /analytics.head is no view/],
    [{ from: { p: 'project.projects' }, fields: ['p.secret'] }, /shares no column secret/],
    [{ from: { p: 'project.projects' }, fields: ['q.title'] }, /no view of the report is named q/],
    [{ from: { p: 'project.projects' }, fields: ['title'] }, /no view of the report is named title/],
    [{ from: { 'p; DROP': 'project.projects' }, fields: ['p; DROP.title'] }, /lowercase letters/],
    [{ from: { p: 'project.projects', m: 'project.milestones' }, fields: ['p.title', 'm.title'] }, /m \(project.milestones\) joins no view before it/],
    [{ from: { p: 'project.projects', m: 'project.milestones' }, join: [['m.due', 'p.budget']], fields: ['p.title'] }, /date and bigint are not one kind/],
    [{ from: { p: 'project.projects', q: 'project.projects' }, join: [['p.id', 'p.id']], fields: ['p.title'] }, /not one with itself/],
    [{ from: { p: 'project.projects' }, measures: { s: { fn: 'sum', of: 'p.title' } } }, /sum of p.title, a text, which is no number/],
    [{ from: { p: 'project.projects' }, measures: { s: { fn: 'median' as 'sum', of: 'p.budget' } } }, /median is no measure/],
    [{ from: { p: 'project.projects' }, measures: { s: { fn: 'avg' } } }, /avg measures a field/],
    [{ from: { i: 'invoice.invoices' }, measures: { s: { fn: 'sum', of: 'i.net' } } }, /measure s: sum of i.net would add amounts in unlike currencies, and foreign exchange is not yet supported: show i.currency as a field/],
    [{ from: { p: 'project.projects' }, fields: ['p.circle'], measures: { s: { fn: 'max', of: 'p.budget' } } }, /max of p.budget would add amounts in unlike currencies/],
    [{ from: { p: 'project.projects' }, measures: { 'S"': { fn: 'count' } } }, /a measure's name/],
    [{ from: { p: 'project.projects' }, fields: ['p.title'], where: [{ field: 'p.budget', op: '>', value: '1; DROP TABLE x' }] }, /not a bigint/],
    [{ from: { p: 'project.projects' }, fields: ['p.title'], where: [{ field: 'p.budget', op: '>', value: 1.5 }] }, /not a bigint/],
    [{ from: { p: 'project.projects' }, fields: ['p.title'], where: [{ field: 'p.due', op: '<', value: 'tomorrow' }] }, /not a date/],
    [{ from: { p: 'project.projects' }, fields: ['p.title'], where: [{ field: 'p.title', op: 'like' as '=', value: '%' }] }, /like is no comparison/],
    [{ from: { p: 'project.projects' }, fields: ['p.title'], where: [{ field: 'p.title', op: 'in', value: [] }] }, /a list of 1 to/],
    [{ from: { p: 'project.projects' }, fields: ['p.title'], where: [{ field: 'p.due', op: 'null', value: '2026-01-01' }] }, /takes no value/],
    [{ from: { p: 'project.projects' }, fields: ['p.title'], where: [{ field: 'p.title', op: '=', value: 'a\0b' }] }, /not a text/],
    [{ from: { p: 'project.projects' }, fields: ['p.title'], order: ['p.budget'] }, /orders by a field it shows/],
    [{ from: { p: 'project.projects' }, fields: ['p.title'], limit: 0 }, /limit 0/],
    [{ from: { p: 'project.projects' }, fields: ['p.title'], limit: 10_001 }, /limit 10001/],
    [{ from: { x: 'person.people' }, fields: ['x.name'] }, /x.name is personal/],
    [{ from: { x: 'person.people' }, measures: { n: { fn: 'count', of: 'x.name' } } }, /x.name is personal/],
    [{ from: { x: 'person.people' }, fields: ['x.address'], where: [{ field: 'x.name', op: '=', value: 'Hugo' }] }, /x.name is personal/],
    [{ from: { x: 'person.people' }, fields: ['x.address'], personal: ['x.address'] }, /personal x.address: no personal column/],
    [{ from: { p: 'project.projects' }, fields: ['p.title'] }, /p \(project\.projects\) is scoped: a report reading it names its reader/],
    [
      { from: { m: 'account_transaction.movements', p: 'project.projects' }, join: [['p.id', 'm.code']], fields: ['p.title'], reader: { person: null, circles: { 'account_transaction.movements': [] } } },
      /p \(project\.projects\) is scoped: the reader's circles in it are not given/,
    ],
    [
      { from: { m: 'account_transaction.movements' }, measures: { n: { fn: 'count' } }, where: [{ field: 'm.debit', op: '>', value: 0 }] },
      /filter m\.debit: account_transaction\.movements is shared by code, day, and no report filters it finer/,
    ],
  ]
  const flag = Object.entries(catalog).flatMap(([view, v]) => Object.entries(v.columns).filter(([, c]) => c.type === 'boolean').map(([col]) => [view, col]))[0]
  assert.ok(flag, 'a view shares a flag')
  bad.push([{ from: { f: flag[0] }, measures: { s: { fn: 'max', of: `f.${flag[1]}` } } }, /has no order/])
  bad.push([{ from: { f: flag[0] }, measures: { n: { fn: 'count' } }, where: [{ field: `f.${flag[1]}`, op: '<', value: true }] }, /a boolean is equal or not/])
  if (shown) {
    const [view, col] = shown
    bad.push([{ from: { a: view }, fields: [`a.${col}`], where: [{ field: `a.${col}`, op: '=', value: '[]' }] }, /only shown, never compared/])
  }
  for (const [report, why] of bad) {
    const reasons = check(report, catalog)
    assert.ok(reasons.some((r) => why.test(r)), `${JSON.stringify(report)}: ${reasons.join('; ') || 'allowed'}`)
    await assert.rejects(analytics.run(report), (e: unknown) => e instanceof Invalid && e.reasons.some((r) => why.test(r)))
  }
  // Every reason at once, not the first alone.
  assert.equal(check({ from: { p: 'project.projects' }, fields: ['p.secret'], limit: 0, order: ['x'] }, catalog, true).length, 3)
  // What is declared reads.
  assert.deepEqual(check({ from: { x: 'person.people' }, fields: ['x.name'], personal: ['x.name'] }, catalog, true), [])
  assert.deepEqual(check({ from: { x: 'person.people' }, fields: ['x.name'], personal: ['x.name'], reader: { person: hugo, circles: { 'person.people': [] } } }, catalog), [])
  // A saved definition names no reader: whoever runs it reads it.
  assert.deepEqual(check({ from: { x: 'person.people' }, fields: ['x.address'], reader: { person: hugo, circles: {} } }, catalog, true), [
    'a saved report names no reader: whoever runs it reads it',
  ])
})

test('a report reads a scoped view for its reader alone: the rows of the circles they read it in, and their own', async () => {
  const titles = async (reader: Report['reader']) =>
    (await analytics.run({ from: { p: 'project.projects' }, fields: ['p.title'], order: ['p.title'], reader })).rows.map((r) => r['p.title'])
  const web = await rows<{ title: string }>(`SELECT title FROM project.projects WHERE circle = 'web' ORDER BY title`)
  assert.ok(web.length > 0)
  // The two orders collate accents differently, so the titles compare as sets in one order.
  assert.deepEqual([...(await titles({ person: hugo, circles: { 'project.projects': ['web'] } }))].sort(), web.map((r) => r.title).sort())
  assert.deepEqual(await titles({ person: hugo, circles: { 'project.projects': [] } }), [], 'a reader whose mandates cover nothing reads no row')
  const own = await analytics.run({ from: { x: 'person.people' }, fields: ['x.address'], reader: { person: hugo, circles: { 'person.people': [] } } })
  assert.deepEqual(own.rows, [{ 'x.address': hugo }], 'and their own row, whatever circle it is of')

  // A view joined outer keeps its rows to the reader in the join that
  // meets it, so the view before it keeps its own.
  const { sql } = compile(
    {
      from: { p: 'project.projects', m: 'project.milestones' },
      join: [['m.project', 'p.id']],
      outer: ['m'],
      fields: ['p.title', 'm.title'],
      reader: { person: null, circles: { 'project.projects': ['web'], 'project.milestones': [] } },
    },
    catalog,
  )
  assert.match(sql, /LEFT JOIN \S+ AS "m" ON "m"\."project" = "p"\."id" AND FALSE WHERE \("p"\."circle" IN \('web'\)\)/)

  // The server asks Postgres which circles: Camille's are every circle's.
  const circles = (await rows<{ circle: string }>('SELECT DISTINCT circle FROM project.projects ORDER BY circle')).map((r) => r.circle)
  const all = await camilles.run({ from: { p: 'project.projects' }, fields: ['p.circle'], measures: { n: { fn: 'count' } }, order: ['p.circle'] })
  assert.deepEqual(all.rows.map((r) => r['p.circle']), circles)
})

test('a counted view withholds a cell below open books\' values from a reader outside it, reads it to its circle\'s readers, and no two reports differ by it', async () => {
  // Marketing's time on the Nuvola retainer in September 2026 is Chloé's
  // and Malik's alone, two people, fewer than the five Lanterne's
  // disclosure rule asks.
  const [cell] = await rows<{ n: number; minutes: string }>(`
    SELECT count(*)::int AS n, (SELECT minutes::text FROM project_timesheet.months WHERE project = 'nuvola-retainer' AND month = '2026-09') AS minutes
    FROM project_timesheet.months_contributions WHERE project = 'nuvola-retainer' AND month = '2026-09'`)
  assert.equal(cell.n, 2)
  assert.deepEqual(await rows('SELECT contributors, largest::int, two::int FROM circle.disclosed(cella.verdict_date())'), [{ contributors: 5, largest: 50, two: 80 }])
  const month = (actor: string, where: Report['where'] = []) =>
    scoped(analytics, reader(app, actor)).run({
      from: { m: 'project_timesheet.months' },
      fields: ['m.project'],
      measures: { minutes: { fn: 'sum', of: 'm.minutes' } },
      where: [{ field: 'm.month', op: '=', value: '2026-09' }, ...where],
      order: ['m.project'],
    })
  const nuvola = (r: { rows: Record<string, unknown>[] }) => r.rows.find((x) => x['m.project'] === 'nuvola-retainer')

  // Hugo, Brand's lead, is in no Marketing cell and reads no Marketing time.
  const hugos = await month(hugo)
  assert.equal(nuvola(hugos), undefined, 'withheld from a member outside it')
  assert.ok(hugos.withheld > 0)
  // Malik, Marketing's lead, reads its time by approve-time: it is his to read.
  assert.equal(String(nuvola(await month('malik@lanterne.example'))?.minutes), cell.minutes, 'read whole by its circle\'s reader')
  // Chloé is in it, and reads her own time, not Malik's: it is withheld.
  assert.equal(nuvola(await month('chloe@lanterne.example')), undefined, 'a contributor reads no one else\'s part')
  // Hugo's own cell, his time alone on Ferrand in October, is his.
  const own = await scoped(analytics, reader(app, hugo)).run({
    from: { m: 'project_timesheet.months' },
    fields: ['m.project'],
    where: [{ field: 'm.month', op: '=', value: '2026-10' }],
  })
  assert.ok(own.rows.some((r) => r['m.project'] === 'ferrand-packaging'), 'a reader\'s own cell reads')

  // Differencing: the month's total less every project but Nuvola is no
  // withheld cell, since the total sums only the cells Hugo may read.
  const total = async (where: Report['where']) =>
    Number(
      (
        await scoped(analytics, reader(app, hugo)).run({
          from: { m: 'project_timesheet.months' },
          measures: { minutes: { fn: 'sum', of: 'm.minutes' } },
          where: [{ field: 'm.month', op: '=', value: '2026-09' }, ...(where ?? [])],
        })
      ).rows[0].minutes,
    )
  const whole = await total([])
  const rest = await total([{ field: 'm.project', op: '<>', value: 'nuvola-retainer' }])
  assert.equal(whole - rest, 0, 'the difference is no withheld cell')
  const [truth] = await rows<{ d: string }>(`SELECT sum(minutes) FILTER (WHERE project = 'nuvola-retainer')::text AS d FROM project_timesheet.months WHERE month = '2026-09'`)
  assert.ok(Number(truth.d) > 0, 'though the books hold one')

  // With no disclosure rule, a reader reads only their own cells; and a
  // counted view is read only with all of it given.
  const bare = await analytics.run({
    from: { m: 'project_timesheet.months' },
    measures: { n: { fn: 'count' } },
    reader: { person: null, circles: {}, opens: {}, disclosure: null },
  })
  assert.equal(bare.rows[0].n, 0)
  const counted = { from: { m: 'project_timesheet.months' }, measures: { n: { fn: 'count' as const } } }
  assert.match(check({ ...counted, reader: { person: hugo, circles: {} } }, catalog).join('; '), /m \(project_timesheet\.months\) is counted: the circles the reader's powers over timesheet cover are not given/)
  assert.match(check({ ...counted, reader: { person: hugo, circles: {}, opens: {} } }, catalog).join('; '), /open books' disclosure values are not given/)
  assert.match(check({ ...counted }, catalog).join('; '), /is counted: a report reading it names its reader/)
  assert.match(
    check({ from: { c: 'project_timesheet.months_contributions' }, measures: { n: { fn: 'count' } } }, catalog, true).join('; '),
    /project_timesheet\.months_contributions is the contributions to project_timesheet\.months, which only the port reads/,
  )
})

test('a counted view withholds a cell one person dominates on any measure it sums, though its others pass', async () => {
  // A month of payroll eight people put equal gross into, which passes
  // open books' values for a month's payroll on gross, and whose
  // employer's contributions or net one of them makes most of: its rows
  // set beside the fixture's, past their triggers and the log, and taken
  // back after, so the scenario's log still folds to it.
  const month = '2030-01'
  const eight = ['yusuf', 'julien', 'lea', 'thomas', 'sofia', 'malik', 'chloe', 'camille'].map((n) => `${n}@lanterne.example`)
  assert.deepEqual(await rows(`SELECT month FROM payslip.run WHERE month = '${month}'`), [], `Lanterne holds no pay run for ${month}`)
  // Each person's employee's contributions, employer's and net, on a gross
  // of 2,500 € each.
  const stage = async (slips: [number, number, number][] | null) => {
    await su.query('BEGIN')
    await su.query('SET LOCAL cella.unbound = on')
    await su.query('SET LOCAL session_replication_role = replica')
    await su.query('DELETE FROM payslip.payslip WHERE month = $1', [month])
    await su.query('DELETE FROM payslip.run WHERE month = $1', [month])
    if (slips) {
      await su.query(`INSERT INTO payslip.run (month, generated) VALUES ($1, '2030-01-25')`, [month])
      for (const [i, [employee, employer, net]] of slips.entries()) {
        await su.query(
          `INSERT INTO payslip.payslip (month, member, minutes, gross, employee, employer, net) VALUES ($1, $2, 9000, cella.amount(250000), cella.amount($3::bigint), cella.amount($4::bigint), cella.amount($5::bigint))`,
          [month, eight[i], employee, employer, net],
        )
      }
    }
    await su.query('COMMIT')
  }
  const read = async (actor: string) =>
    (
      await scoped(analytics, reader(app, actor)).run({
        from: { m: 'payslip.months' },
        fields: ['m.month', 'm.gross', 'm.employer', 'm.net'],
        where: [{ field: 'm.month', op: '=', value: month }],
      })
    ).rows
  const even: [number, number, number] = [55000, 100000, 195000]
  try {
    // Lanterne's rule holds a month's payroll at eight people, past the
    // five it asks of every other total, and a project's spending at three:
    // five even payslips are withheld.
    assert.deepEqual(await rows(`SELECT view, contributors FROM circle.disclosed_views(cella.verdict_date()) ORDER BY view`), [
      { view: 'expense_project.spent', contributors: 3 },
      { view: 'payslip.months', contributors: 8 },
    ])
    await stage(eight.slice(0, 5).map(() => even))
    assert.deepEqual(await read(hugo), [], 'five people are too few for a month of payroll')
    // Every measure even: Hugo, in no part of it, reads it.
    await stage(eight.map(() => even))
    const passes = (await read(hugo)).map((r) => [r['m.month'], Number(r['m.gross']), Number(r['m.employer']), Number(r['m.net'])])
    assert.deepEqual(passes, [[month, 2000000, 800000, 1560000]], 'a month that passes on every measure reads')

    // Gross even, and one person's employer's contributions most of the
    // month's: withheld from Hugo, though gross alone would pass.
    await stage([[55000, 900000, 195000], ...eight.slice(1).map(() => even)])
    const [cell] = await rows<{ largest: number; total: number }>(
      `SELECT max(employer)::int AS largest, sum(employer)::int AS total FROM payslip.months_contributions WHERE month = '${month}'`,
    )
    assert.ok(cell.largest * 100 > 50 * cell.total, 'one person makes most of the employer\'s contributions')
    assert.deepEqual(await read(hugo), [], 'withheld from a member outside it')
    // Camille approves the coop's payroll, so its pay is hers to read.
    const camilles = await read(camille)
    assert.equal(camilles.length, 1, 'read whole by its circle\'s reader')
    assert.equal(Number(camilles[0]['m.employer']), 1600000)

    // Gross even, and two people's net most of the month's.
    await stage([[5000, 100000, 245000], [5000, 100000, 245000], ...eight.slice(2).map((): [number, number, number] => [240000, 100000, 10000])])
    assert.deepEqual(await read(hugo), [], 'withheld where two make most of the net')
  } finally {
    await stage(null)
  }
})

test("a non-voter's pay stays withheld at its floor under a rule that removes every floor, and reads once they opt in", async () => {
  // Open books' rule loosened past every floor, at one person, 100 % and
  // 100 %, and a month of payroll three people put equal pay into: set
  // beside the fixture's past their triggers and the log, and taken back
  // after, so the scenario's log still folds to it. Inès, an employee who
  // is no member, did not count on the motion that adopted the rule.
  const month = '2030-02'
  const disclose = single(personApi.disclose)
  const [rule] = await rows<{ policy: string }>(`SELECT policy FROM circle.disclosed(cella.verdict_date())`)
  const electorate = (await rows<{ person: string }>(`SELECT person FROM circle.electorate WHERE policy = '${rule.policy}' ORDER BY person`)).map((r) => r.person)
  assert.ok(!electorate.includes(ines) && electorate.includes(hugo), 'Inès had no vote on the rule, Hugo did')
  const floored = async () => (await rows<{ f: string }>(`SELECT f FROM circle_person.floored(cella.verdict_date()) f`)).map((r) => r.f)
  assert.ok((await floored()).includes(ines), 'so her figures keep each floor')
  const replica = async (work: () => Promise<void>) => {
    await su.query('BEGIN')
    await su.query('SET LOCAL cella.unbound = on')
    await su.query('SET LOCAL session_replication_role = replica')
    await work()
    await su.query('COMMIT')
  }
  const [values] = await rows<{ contributors: number; largest: string; two: string }>(
    `SELECT contributors, largest::text, two::text FROM circle.disclosure WHERE policy = '${rule.policy}'`,
  )
  const views = await rows<{ view: string; contributors: number; largest: string; two: string }>(
    `SELECT v.view, v.contributors, v.largest::text, v.two::text FROM circle.disclosure_view v JOIN circle.disclosure d ON d.id = v.disclosure WHERE d.policy = '${rule.policy}'`,
  )
  const stage = (people: string[]) =>
    replica(async () => {
      await su.query('DELETE FROM payslip.payslip WHERE month = $1', [month])
      await su.query('DELETE FROM payslip.run WHERE month = $1', [month])
      if (people.length) {
        await su.query(`INSERT INTO payslip.run (month, generated) VALUES ($1, '2030-02-25')`, [month])
        for (const p of people) {
          await su.query(
            `INSERT INTO payslip.payslip (month, member, minutes, gross, employee, employer, net) VALUES ($1, $2, 9000, cella.amount(250000), cella.amount(55000), cella.amount(100000), cella.amount(195000))`,
            [month, p],
          )
        }
      }
    })
  const read = async (actor: string) =>
    (
      await scoped(analytics, reader(app, actor)).run({
        from: { m: 'payslip.months' },
        fields: ['m.month', 'm.gross'],
        where: [{ field: 'm.month', op: '=', value: month }],
      })
    ).rows.map((r) => [r['m.month'], Number(r['m.gross'])])
  assert.deepEqual(await rows(`SELECT month FROM payslip.run WHERE month = '${month}'`), [], `Lanterne holds no pay run for ${month}`)
  try {
    await replica(async () => {
      await su.query(`UPDATE circle.disclosure SET contributors = 1, largest = 100, two = 100 WHERE policy = $1`, [rule.policy])
      await su.query(`UPDATE circle.disclosure_view v SET contributors = 1, largest = 100, two = 100 FROM circle.disclosure d WHERE d.id = v.disclosure AND d.policy = $1`, [rule.policy])
    })
    // Three voters' pay follows the rule, though it is below every floor.
    const voters = ['yusuf', 'julien', 'lea'].map((n) => `${n}@lanterne.example`)
    await stage(voters)
    assert.deepEqual(await read(hugo), [[month, 750000]], "three voters' month reads under a rule that removes every floor")
    // Two voters and Inès: her part keeps payslip's floor of five, so the
    // month is withheld from Hugo, who reads no pay by his powers.
    await stage([...voters.slice(0, 2), ines])
    assert.deepEqual(await read(hugo), [], "the month holding a non-voter's pay stays withheld at its floor")
    // No one opts in for her: Hugo's write is refused with the rule's words.
    const refused = await disclose({ person: ines, discloses: true }, as(hugo))
    assert.equal(refused.state, 'refused', 'no one opts in for another')
    assert.match(refused.state === 'refused' ? refused.reason : '', /their own figures in or out of open books/)
    assert.deepEqual(await read(hugo), [], 'still withheld')
    // She opts in herself: her figures follow the rule, and the month reads.
    const opted = await disclose({ person: ines, discloses: true }, as(ines))
    assert.equal(opted.state, 'settled', JSON.stringify(opted))
    assert.ok(!(await floored()).includes(ines))
    assert.deepEqual(await read(hugo), [[month, 750000]], 'once she opts in, the month reads')
    // And out again: the floor binds her pay once more.
    const out = await disclose({ person: ines, discloses: false }, as(ines))
    assert.equal(out.state, 'settled', JSON.stringify(out))
    assert.deepEqual(await read(hugo), [], 'withheld again once she opts out')
  } finally {
    await stage([])
    await replica(async () => {
      await su.query(`UPDATE circle.disclosure SET contributors = $2, largest = $3, two = $4 WHERE policy = $1`, [rule.policy, values.contributors, values.largest, values.two])
      for (const v of views) {
        await su.query(`UPDATE circle.disclosure_view x SET contributors = $3, largest = $4, two = $5 FROM circle.disclosure d WHERE d.id = x.disclosure AND d.policy = $1 AND x.view = $2`, [
          rule.policy,
          v.view,
          v.contributors,
          v.largest,
          v.two,
        ])
      }
    })
  }
})

test('a line on a member\'s capital account that names no one is withheld from a reader outside the books, and read by whoever keeps them', async () => {
  // An entry crediting a member's capital account, its lines naming no
  // person, as a fixture may post one: set beside the fixture's past their
  // triggers and the log, and taken back after, so the scenario's log
  // still folds to it.
  const [held] = await rows<{ code: string }>(`SELECT code FROM account.account WHERE holder IS NOT NULL ORDER BY code LIMIT 1`)
  const [keeper] = await rows<{ holder: string }>(`SELECT holder FROM circle.tenure WHERE role = 'finance' ORDER BY holder LIMIT 1`)
  assert.ok(held && keeper, 'Lanterne holds a member\'s capital account and a finance role\'s holder')
  const entry = 'je-9901'
  const stage = async (on: boolean) => {
    await su.query('BEGIN')
    await su.query('SET LOCAL cella.unbound = on')
    await su.query('SET LOCAL session_replication_role = replica')
    await su.query('DELETE FROM transaction.line WHERE entry = $1', [entry])
    await su.query('DELETE FROM transaction.entry WHERE id = $1', [entry])
    if (on) {
      await su.query(`INSERT INTO transaction.entry (id, date, label) VALUES ($1, '2030-02-14', 'A capital line')`, [entry])
      await su.query(
        `INSERT INTO transaction.line (entry, n, account, side, amount) VALUES ($1, 1, '512', 'debit', cella.amount(12300)), ($1, 2, $2, 'credit', cella.amount(12300))`,
        [entry, held.code],
      )
    }
    await su.query('COMMIT')
  }
  const read = (actor: string) =>
    scoped(analytics, reader(app, actor)).run({
      from: { p: 'transaction.postings' },
      fields: ['p.account', 'p.credit'],
      where: [{ field: 'p.entry', op: '=', value: entry }],
      order: ['p.account'],
    })
  try {
    await stage(true)
    // Each line counts, as no one's where it names no one.
    assert.deepEqual(await rows(`SELECT account, person FROM transaction.postings_contributions WHERE entry = '${entry}' ORDER BY account`), [
      { account: '512', person: null },
      { account: held.code, person: null },
    ].sort((a, b) => a.account.localeCompare(b.account)))
    // Hugo keeps no books: neither the member's account nor the bank's
    // line beside it reads.
    const hugos = await read(hugo)
    assert.deepEqual(hugos.rows, [], 'withheld from a reader outside the books')
    assert.ok(hugos.withheld >= 2)
    // Finance's holder records the entries, so the journal is theirs to read.
    const theirs = (await read(keeper.holder)).rows.map((r) => [r['p.account'], Number(r['p.credit'])])
    assert.deepEqual(theirs, [['512', 0], [held.code, 12300]].sort((a, b) => String(a[0]).localeCompare(String(b[0]))), 'read whole by whoever keeps the books')
  } finally {
    await stage(false)
  }
})
