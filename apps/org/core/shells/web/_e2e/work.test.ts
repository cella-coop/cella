// The work scenario, end to end on a seeded Lanterne through the built
// shell: the work pages render; Thomas creates a task, Yusuf gives it to
// him and files it under the Halles shop, and Thomas moves it across the
// board and completes it; he logs time against the shop and his week from
// the form, each naming Web, the circle it was worked for, submits Web's
// October, and once the month is over Yusuf, Web's lead, approves it,
// which closes it to new entries and leaves no root month open; Yusuf may not approve his own month; no share or budget
// goes beyond the pot; and a lead budgets their own circle's projects
// alone, by their mandates' scope. Run by `cella test`, which builds the shell first,
// on a fresh database.
// covers: contact contact-project employment-project-timesheet invoice invoice-project project project-timesheet task timesheet

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { weeks } from '@cella/org-graft-employment-project-timesheet/api'
import { Shell } from './serve.ts'

const su = new pg.Client()
const shell = new Shell(su)

const thomas = 'thomas@lanterne.example'
const yusuf = 'yusuf@lanterne.example'
const hugo = 'hugo@lanterne.example'
const ines = 'ines@lanterne.example'
const shop = 'Les Halles Paysannes, online shop'

const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
// The board kanban's swimlane for a project, each its own run of
// columns (the board rework, 20 Nov): scoped to it first, so the same
// column name in another project's swimlane is never mistaken for it.
const swimlane = (html: string, project: string) => html.split(`aria-label="Project: ${project},`)[1]?.split('class="swimlane"')[0] ?? ''
const lane = (html: string, name: string) => html.split(`data-drop-list="${name}"`)[1]?.split('data-drop-list=')[0] ?? ''

let task = ''

before(async () => {
  await su.connect()
  await shell.start('2026-10-24')
})

after(async () => {
  await shell.stop()
  await su.end()
})

test('the seed holds Lanterne\'s work: its projects, tasks and time from the founding', async () => {
  // The fixture's own files hold the last months; the generated years run from the founding.
  const counts = await one<{ projects: string; tasks: string; entries: string; approved: string; first: string; sept: string }>(
    `SELECT (SELECT count(*) FROM project.project) AS projects, (SELECT count(*) FROM task.task) AS tasks,
            (SELECT count(*) FROM timesheet.entry) AS entries,
            (SELECT count(*) FROM timesheet.period WHERE month = '2026-09' AND approved IS NOT NULL) AS approved,
            (SELECT min(day)::text FROM timesheet.entry) AS first,
            (SELECT count(*) FROM timesheet.entry WHERE day >= '2026-09-01') AS sept`,
  )
  assert.ok(Number(counts.projects) > 24 && Number(counts.tasks) > 58 && Number(counts.entries) > 907, 'the years before the fixture\'s own files are there')
  assert.deepEqual({ approved: counts.approved, first: counts.first, sept: counts.sept }, { approved: '11', first: '2021-03-01', sept: '907' })
  const days = await one<{ off: string }>(
    `SELECT count(*) AS off FROM (SELECT member, day FROM timesheet.entry GROUP BY member, day HAVING sum(minutes) <> 420) d`,
  )
  assert.equal(days.off, '0', 'every worker logs seven hours a working day')
})

test('the work pages render, each collection in its own layout', async () => {
  const pages: [string, string][] = [
    ['/projects', 'Les Halles Paysannes, online shop'],
    ['/projects/halles-shop?tab=milestones', 'Care and handover'],
    ['/projects/halles-shop?tab=tasks', 'Fix VAT display on mixed baskets'],
    ['/projects/halles-shop?tab=budget', 'Spent of the budget'],
    ['/tasks', 'Press check at the printer'],
    ['/tasks/t-6', 'Fix VAT display on mixed baskets'],
    ['/timesheets', 'Shop: VAT fixes'],
    [`/people/${yusuf}?tab=work`, 'Timesheets'],
    ['/contacts/halles?tab=projects', 'Les Halles Paysannes, online shop'],
    ['/invoices/F-2026-0054', 'Les Halles Paysannes, online shop'],
  ]
  // Across circles, so a list holds every circle's rows Thomas reads.
  for (const [path, says] of pages.map(([p, s]) => [`${p}${p.includes('?') ? '&' : '?'}across=1`, s])) {
    const { status, text } = await shell.page(path, thomas)
    assert.equal(status, 200, path)
    assert.ok(text.includes(says), `${path} says ${says}`)
  }
  // A project's Tasks tab lists the tasks collection scoped to it: the
  // shop's tasks, and none of another project's.
  const scoped = (await shell.page('/projects/halles-shop?tab=tasks&across=1', thomas)).text
  assert.ok(scoped.includes('href="/tasks/t-6"') && !scoped.includes('Press check at the printer'), "the shop's Tasks tab lists its tasks alone")
  assert.ok(!scoped.includes('aria-label="Views"'), 'under the project\'s header, with no views of its own')
  const commissioned = (await shell.page('/contacts/halles?tab=projects&across=1', thomas)).text
  assert.ok(commissioned.includes('href="/projects/halles-shop"') && !commissioned.includes('href="/projects/ferrand-packaging"'), "a contact's Projects tab lists the projects it commissioned alone")
  // An invoice is the circle's whose project it bills: F-2026-0052 is
  // Brand's, so Inès, in Web and no member, reads none of it and finds no
  // page, while Thomas, a member, reads it by open books.
  const brands = await shell.page('/invoices/F-2026-0052', ines)
  assert.equal(brands.status, 404, 'a Brand invoice is none to Inès')
  assert.ok(!brands.text.includes('Maison Ferrand, packaging'), 'a Brand project\'s title is none to Inès')
  assert.ok((await shell.page('/invoices/F-2026-0052', thomas)).text.includes('Maison Ferrand, packaging'), 'Thomas reads it by open books')
  assert.ok((await shell.page('/invoices/F-2026-0052', hugo)).text.includes('Maison Ferrand, packaging'), 'and Brand\'s lead reads it')
  const time = await shell.page('/timesheets', thomas)
  assert.ok(!time.text.includes('Books, invoicing, payroll and contracts'), 'Thomas reads his own time, not Julien\'s')
  const projects = await shell.page('/projects?across=1', thomas)
  assert.match(projects.text, /class="list[\s"]/, 'projects open as a list, by circle')
  assert.ok(projects.text.includes('Les Halles Paysannes') && projects.text.includes('3 / 4'), 'a row names its contact and its milestones')
  const tasks = await shell.page('/tasks?across=1', thomas)
  assert.match(tasks.text, /class="board[\s"]/, 'tasks open as a board')
  for (const l of ['backlog', 'next', 'active', 'review', 'done']) {
    assert.ok(tasks.text.includes(`data-drop-list="${l}"`), `the board has its ${l} column`)
  }
  assert.match((await shell.page('/timesheets?across=1', thomas)).text, /class="table[\s"]|<table/, 'timesheets open as a table')
  const tabs = await shell.page('/projects/halles-shop', thomas)
  for (const tab of ['Overview', 'Tasks', 'Milestones', 'Budget']) {
    assert.ok(tabs.text.includes(`>${tab}<`), `a project's page has its ${tab} tab`)
  }
  for (const tab of ['time', 'expenses', 'invoices']) {
    assert.ok(!tabs.text.includes(`?tab=${tab}"`), `a project's page has no ${tab} tab, its Budget holding it`)
  }
  assert.ok(!tabs.text.includes('href="/invoices/F-2026-0054"'),'its overview leaves its invoices to their tab')
  const invoiced = await shell.page('/projects/halles-shop?tab=budget', thomas)
  assert.ok(/>Net<\/dt>.*?36\s000,00\s€/s.test(invoiced.text) && invoiced.text.includes('F-2026-0054'), 'its Budget tab lists what it invoiced, the net as a figure')
})

test('Thomas creates a task; Yusuf gives it to him and files it under the shop\'s care', async () => {
  const created = await shell.act('/tasks', 'create', { title: 'Audit the checkout for RGAA', priority: 'high', due: '2026-10-30' }, thomas)
  assert.equal(created.state, 'settled', created.reason)
  task = (await one<{ id: string }>(`SELECT id FROM task.task WHERE title = 'Audit the checkout for RGAA'`)).id
  assert.equal(task, 't-59', 'numbered on from the seed')
  const assigned = await shell.act(`/tasks/${task}`, 'assign', { member: thomas }, yusuf)
  assert.equal(assigned.state, 'settled', assigned.reason)
  const filed = await shell.act(`/tasks/${task}`, 'file', { place: 'halles-shop#4' }, yusuf)
  assert.equal(filed.state, 'settled', filed.reason)
  const away = await shell.act(`/tasks/${task}`, 'assign', { member: 'ines@lanterne.example' }, yusuf)
  assert.equal(away.state, 'refused')
  assert.match(away.reason ?? '', /the assignee is no active member: a task goes to one/)
  assert.ok(lane(swimlane((await shell.page('/tasks?across=1', thomas)).text, shop), 'next').includes('Audit the checkout for RGAA'), 'it waits in Next')
})

test('Thomas drags it into Active, then Review, then Done, each drop a write signed as him', async () => {
  // What the board posts on a drop: the write its column names, with the
  // column entered.
  for (const to of ['active', 'review']) {
    const moved = await shell.act(`/tasks/${task}`, 'move', { to }, thomas)
    assert.deepEqual([moved.op, moved.state], ['task:task:move', 'settled'])
    assert.ok(lane(swimlane((await shell.page('/tasks?across=1', thomas)).text, shop), to).includes('Audit the checkout for RGAA'), `it moves into ${to}`)
  }
  const done = await shell.act(`/tasks/${task}`, 'complete', { to: 'done' }, thomas)
  assert.deepEqual([done.op, done.state], ['task:task:complete', 'settled'])
  assert.deepEqual(await one(`SELECT status, to_char(completed, 'YYYY-MM-DD') AS completed FROM task.task WHERE id = $1`, [task]), {
    status: 'done',
    completed: '2026-10-24',
  })
  const into = await shell.act(`/tasks/${task}`, 'move', { to: 'done' }, thomas)
  assert.equal(into.state, 'failed', 'done is a completion, not a move')
  // A task's priority and due day are registers of their own, changed
  // one at a time from its page.
  const set = await shell.act(`/tasks/${task}`, 'set', { set: 'priority', priority: 'urgent' }, thomas)
  assert.deepEqual([set.op, set.state], ['task:task:set', 'settled'])
  const due = await shell.act(`/tasks/${task}`, 'set', { set: 'due', due: '2026-11-20' }, thomas)
  assert.equal(due.state, 'settled')
  assert.deepEqual(await one(`SELECT priority, to_char(due, 'YYYY-MM-DD') AS due FROM task.task WHERE id = $1`, [task]), { priority: 'urgent', due: '2026-11-20' })
  const cleared = await shell.act(`/tasks/${task}`, 'set', { set: 'due', due: '' }, thomas)
  assert.equal(cleared.state, 'settled')
  assert.deepEqual(await one(`SELECT priority, due FROM task.task WHERE id = $1`, [task]), { priority: 'urgent', due: null })
})

// A `<div id="id">`'s own content, its nested divs skipped over by their
// depth, so a popover that holds another (a person's avatar, a colour
// swatch) is read whole and never cut short by its own first `</div>`.
function divContent(html: string, id: string): string {
  const at = html.indexOf(`id="${id}"`)
  if (at === -1) return ''
  const tagEnd = html.indexOf('>', at) + 1
  let depth = 1
  let i = tagEnd
  while (depth > 0) {
    const close = html.indexOf('</div>', i)
    if (close === -1) return html.slice(tagEnd)
    const open = html.indexOf('<div', i)
    if (open !== -1 && open < close) {
      depth++
      i = open + 4
    } else {
      depth--
      i = close + 6
    }
  }
  return html.slice(tagEnd, i - 6)
}

// The options a select of the page's offers, in order, by its name, as
// its form binds it (`f.<name>[]/<form>`): the UI core's Select names its
// trigger so and controls its own popover list (`aria-controls`), read
// whole by its id, never by what happens to follow it on the page.
const offered = (html: string, name: string) => {
  const at = html.indexOf(`data-name="f.${name}[]/`)
  if (at === -1) return []
  const tagStart = html.lastIndexOf('<button', at)
  const tag = html.slice(tagStart, html.indexOf('>', at))
  const list = tag.match(/aria-controls="([^"]+)"/)?.[1]
  if (!list) return []
  return [...divContent(html, list).matchAll(/role="option"[^>]*data-value="([^"]*)"/g)].map((m) => m[1])
}


test('Thomas logs time against the shop for Web, its circle, which the page offers him first', async () => {
  const { text } = await shell.page('/projects/halles-shop?tab=budget', thomas)
  assert.deepEqual(offered(text, 'circle'), ['web', 'ag', 'clients', 'tools'], 'the shop is Web\'s, offered before the assembly, Clients and Tools he also sits in')
  const logged = await shell.act('/projects/halles-shop', 'log', { day: '2026-10-24', hours: '2,5', billable: 'billable', circle: 'web', note: 'Checkout audit' }, thomas)
  assert.equal(logged.state, 'settled', logged.reason)
  const booked = await one<{ project: string; circle: string }>(
    `SELECT b.project, e.circle FROM project_timesheet.booking b JOIN timesheet.entry e ON e.id = b.entry WHERE e.note = 'Checkout audit'`,
  )
  assert.deepEqual(booked, { project: 'halles-shop', circle: 'web' })
})

test('Thomas logs his week from the form, each row naming the circle its time is worked for, and both rows land in Web\'s October', async () => {
  // The week names each row's circle: the shop's offers Web first, the
  // org's own time the root's, and he chooses Web for it, the time he
  // gave Web's own meeting. The week is read as the server reads it for
  // him, through the app's connection as its actor.
  const app = new pg.Client({ user: 'cella_app' })
  await app.connect()
  await app.query(`SELECT set_config('cella.actor', $1, false)`, [thomas])
  const [now] = await weeks(app, thomas)
  await app.end()
  assert.equal(now.monday, '2026-10-19')
  const circles = (project: string) => now.rows.find((r) => r.project === project)?.circles.map((c) => c.id)
  assert.deepEqual(circles('halles-shop'), ['web', 'ag', 'clients', 'tools'])
  assert.deepEqual(circles(''), ['ag', 'clients', 'tools', 'web'])
  const week: [string, string][] = [
    ['row', 'halles-shop'],
    ['row', '_'],
    ['day', '2026-10-24'],
    ['circle.halles-shop', 'web'],
    ['circle._', 'web'],
    ['cell.halles-shop.2026-10-24', '1'],
    ['cell._.2026-10-24', '0,5'],
  ]
  const logged = await shell.act('/timesheets', 'week', week, thomas)
  assert.equal(logged.state, 'settled', logged.reason)
  const entries = await su.query(
    `SELECT e.circle, e.minutes, b.project FROM timesheet.entry e LEFT JOIN project_timesheet.booking b ON b.entry = e.id
     WHERE e.member = $1 AND e.day = '2026-10-24' ORDER BY e.minutes`,
    [thomas],
  )
  assert.deepEqual(entries.rows, [
    { circle: 'web', minutes: 30, project: null },
    { circle: 'web', minutes: 60, project: 'halles-shop' },
    { circle: 'web', minutes: 150, project: 'halles-shop' },
  ])
})

test('Thomas submits October; Yusuf cannot approve it before the month ends', async () => {
  const ahead = await shell.act('/timesheets', 'log', { day: '2026-10-26', hours: '7', billable: 'billable' }, thomas)
  assert.equal(ahead.state, 'refused')
  assert.match(ahead.reason ?? '', /an entry for 2026-10-26 is in the future\. Log it \d{4}-\d{2}-\d{2} or earlier\./)
  const submitted = await shell.act(`/people/${thomas}`, 'submit', { month: '2026-10/web' }, thomas)
  assert.equal(submitted.state, 'settled', submitted.reason)
  const forOther = await shell.act(`/people/${yusuf}`, 'submit', { month: '2026-10/web' }, thomas)
  assert.equal(forOther.state, 'refused')
  assert.match(forOther.reason ?? '', /the actor holds log-time by no mandate covering .* over its holder's own records alone, and the write concerns another person's/)
  const early = await shell.act(`/people/${thomas}`, 'approve', { month: '2026-10/web' }, yusuf)
  assert.equal(early.state, 'refused')
  assert.match(early.reason ?? '', /2026-10 is not over\. Approve it from 2026-11-01\./)
})

test('in November Yusuf, Web\'s lead, approves Thomas\'s October for Web, all of his time, with no root month left open beside it; his own he may not approve', async () => {
  await shell.start('2026-11-02')
  const approved = await shell.act(`/people/${thomas}`, 'approve', { month: '2026-10/web' }, yusuf)
  assert.deepEqual([approved.op, approved.state], ['timesheet:period:approve', 'settled'])
  // Every hour he logged from the shell named Web, so Web's month is all
  // of his October, and approving it closes it to the week form too.
  const months = await su.query(`SELECT circle, state FROM timesheet.sheet WHERE member = $1 AND month = '2026-10' ORDER BY circle`, [thomas])
  assert.deepEqual(months.rows, [{ circle: 'web', state: 'approved' }])
  const late = await shell.act(
    '/timesheets',
    'week',
    [
      ['row', 'halles-shop'],
      ['day', '2026-10-30'],
      ['circle.halles-shop', 'web'],
      ['cell.halles-shop.2026-10-30', '1'],
    ],
    thomas,
  )
  assert.equal(late.state, 'refused')
  assert.match(late.reason ?? '', /2026-10 in web was approved on 2026-11-02/)
  const november = await shell.act('/timesheets', 'log', { day: '2026-11-02', hours: '7', billable: 'billable' }, thomas)
  assert.equal(november.state, 'settled', 'November is open')
  const own = await shell.act(`/people/${yusuf}`, 'submit', { month: '2026-10/web' }, yusuf)
  assert.equal(own.state, 'settled', own.reason)
  const self = await shell.act(`/people/${yusuf}`, 'approve', { month: '2026-10/web' }, yusuf)
  assert.equal(self.state, 'refused')
  assert.match(self.reason ?? '', /the member may not approve their own time\. Ask another approver\./)
  const { text } = await shell.page(`/people/${thomas}?tab=work`, thomas)
  assert.ok(text.includes('Yusuf Demir'), 'his page names who approved his month')
})

test('no share goes beyond what is left of the budget, and no budget falls below its shares', async () => {
  const beyond = await shell.act('/projects/ferrand-packaging', 'share', { member: 'sofia@lanterne.example', amount: '13000' }, hugo)
  assert.equal(beyond.state, 'refused')
  assert.match(beyond.reason ?? '', /exceeds what is left of ferrand-packaging's budget, 1200000 of 1400000 cents/)
  const within = await shell.act('/projects/ferrand-packaging', 'share', { member: 'sofia@lanterne.example', amount: '600' }, hugo)
  assert.equal(within.state, 'settled', within.reason)
  const below = await shell.act('/projects/ferrand-packaging', 'budget', { amount: '2000' }, hugo)
  assert.equal(below.state, 'refused')
  assert.match(below.reason ?? '', /ferrand-packaging's shares come to 260000 cents, more than a budget of 200000/)
  const raised = await shell.act('/projects/ferrand-packaging', 'budget', { amount: '15000' }, hugo)
  assert.deepEqual([raised.op, raised.state], ['project:project:budget', 'settled'])
  const capped = await shell.act('/projects/halles-shop', 'budget', { amount: '60000' }, yusuf)
  assert.equal(capped.state, 'refused', 'a lead sets budgets up to 15 000 €')
  assert.match(capped.reason ?? '', /holds no mandate for set-budget up to/)
})

test('a lead\'s mandates cover their own circle\'s projects: Yusuf, Web\'s lead, budgets Web\'s and is refused Brand\'s', async () => {
  const own = await shell.act('/projects/clairval-site', 'budget', { amount: '14000' }, yusuf)
  assert.deepEqual([own.op, own.state], ['project:project:budget', 'settled'], own.reason)
  const brand = await shell.act('/projects/velo-identity', 'budget', { amount: '3400' }, yusuf)
  assert.equal(brand.state, 'refused')
  assert.match(brand.reason ?? '', /holds set-budget by no mandate covering brand's records/)
  // His mandates mark their scope; the manager's mark none and cover the whole org.
  const scopes = await one<{ lead: string[]; manager: string[] }>(
    `SELECT array_agg(DISTINCT coalesce(scope, '—')) FILTER (WHERE grantee = 'lead' AND power IN ('manage-project', 'set-budget')) AS lead,
            array_agg(DISTINCT coalesce(scope, '—')) FILTER (WHERE grantee = 'manager' AND power IN ('manage-project', 'set-budget')) AS manager
     FROM circle.mandate`,
  )
  assert.deepEqual(scopes, { lead: ['own'], manager: ['—'] })
})

test('the log the work wrote verifies', async () => {
  assert.equal((await one<{ v: boolean }>('SELECT cella.verify_log() AS v')).v, true)
})
