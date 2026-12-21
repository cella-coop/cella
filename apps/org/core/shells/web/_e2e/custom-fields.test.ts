// The fields scenario, end to end on a seeded Lanterne, through the built
// shell: Yusuf, who arranges Web, defines an estimate, a number, on its
// tasks from a task's page, and one of a type not core's is refused, as
// is Léa's define, who arranges nothing; Léa fills it on a task of Web's,
// and its page shows it to her and to Inès, who reads Web's tasks; a value
// not a number, and a fill of a field not defined in the task's circle,
// are refused. Hugo defines a print budget on Brand's tasks and Sofia fills
// it on one; Inès, who reads no task of Brand's, reads neither the task
// nor its fields. The tasks table draws each as a column once a view
// shows it, by the address or a saved view, and Inès finds neither
// Brand's field nor its value there. A collection filters the tasks by
// Web's estimate, orders them by it both ways, a later page continuing
// the order, and groups them by a text field and by a day's month, each
// in SQL; Inès, who reads no task of Brand's, finds one in no group and
// no count, asked of the read itself. Fields are read behind the
// record's own read (field's index.md, "Reads"). Run by `cella test e2e custom-fields`.
// covers: task

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { read, type Source } from '@cella/org-db'
import { valuing } from '@cella/org-field/api'
import { source } from '#lib/server/slices.ts'
import { Shell } from './serve.ts'

const su = new pg.Client()
const shell = new Shell(su)
const app = new pg.Client({ user: 'cella_app' })

const yusuf = 'yusuf@lanterne.example'
const lea = 'lea@lanterne.example'
const hugo = 'hugo@lanterne.example'
const sofia = 'sofia@lanterne.example'
const ines = 'ines@lanterne.example'

// A task of Web's and one of Brand's, as Lanterne's fixture holds them.
const web = 't-1'
const brand = 't-1001'

const field = async (name: string) =>
  (await su.query<{ id: string; circle: string; type: string }>('SELECT id, circle, type FROM field.field WHERE name = $1', [name])).rows[0]

before(async () => {
  await su.connect()
  await shell.start('2026-10-24')
  await app.connect()
})

after(async () => {
  await app.end()
  await shell.stop()
  await su.end()
})

// The app's role reading as `actor`, as a page's read does.
const as = async (actor: string) => {
  await app.query(`SELECT set_config('cella.actor', $1, false)`, [actor])
  return app
}

// The tasks the built shell's tasks table draws for `actor` across every
// circle through the address's `search`, by id in the order drawn.
async function tasks(actor: string, search: string) {
  const page = await shell.page(`/tasks?view=table&across=1&${search}`, actor)
  assert.equal(page.status, 200, search)
  return [...page.text.matchAll(/href="\/tasks\/(t-\d+)"/g)].map((m) => m[1]).filter((id, i, ids) => ids[i - 1] !== id)
}

// The tasks' source as a read that keeps, orders or counts by a custom
// field composes it, its rows' custom values merged over each.
const customised = (): Source => ({ ...(source('tasks') as Source), valued: valuing('tasks') })

test('Yusuf defines an estimate on Web\'s tasks; a type not core\'s, and Léa, who arranges nothing, are refused', async () => {
  const done = await shell.act(`/tasks/${web}`, 'define', { name: 'Estimate', type: 'number' }, yusuf)
  assert.equal(done.state, 'settled', done.reason)
  assert.deepEqual(await field('Estimate'), { id: 'fd-0001', circle: 'web', type: 'number' })
  const odd = await shell.act(`/tasks/${web}`, 'define', { name: 'Share', type: 'percent' }, yusuf)
  assert.notEqual(odd.state, 'settled')
  assert.match(odd.reason ?? '', /one of core's types/)
  const unarranged = await shell.act(`/tasks/${web}`, 'define', { name: 'Mood', type: 'text' }, lea)
  assert.notEqual(unarranged.state, 'settled')
  assert.equal(await field('Mood'), undefined)
})

test('Léa fills the estimate on a task of Web\'s, which its page shows; a value not a number is refused', async () => {
  const done = await shell.act(`/tasks/${web}`, 'fill', { field: 'fd-0001', type: 'number', value: '3' }, lea)
  assert.equal(done.state, 'settled', done.reason)
  for (const who of [lea, ines]) {
    const page = await shell.page(`/tasks/${web}`, who)
    assert.equal(page.status, 200, who)
    assert.match(page.text, /Estimate/, who)
  }
  const word = await shell.act(`/tasks/${web}`, 'fill', { field: 'fd-0001', type: 'number', value: 'three' }, lea)
  assert.notEqual(word.state, 'settled')
  assert.match(word.reason ?? '', /holds a number/)
  const values = await su.query<{ value: unknown }>(`SELECT value FROM field.value WHERE record = $1 ORDER BY length(id), id`, [`tasks/${web}`])
  assert.deepEqual(values.rows, [{ value: 3 }])
})

test('Inès, who reads no task of Brand\'s, reads neither a task of theirs nor its fields', async () => {
  const defined = await shell.act(`/tasks/${brand}`, 'define', { name: 'Print budget', type: 'money' }, hugo)
  assert.equal(defined.state, 'settled', defined.reason)
  const budget = await field('Print budget')
  assert.equal(budget.circle, 'brand')
  const filled = await shell.act(`/tasks/${brand}`, 'fill', { field: budget.id, type: 'money', value: '1200 EUR' }, sofia)
  assert.equal(filled.state, 'settled', filled.reason)
  const shown = await shell.page(`/tasks/${brand}`, sofia)
  assert.match(shown.text, /Print budget/)
  assert.equal((await shell.page(`/tasks/${brand}`, ines)).status, 404)
  // Brand's field is none of Web's tasks', filled there or not.
  const astray = await shell.act(`/tasks/${web}`, 'fill', { field: budget.id, type: 'money', value: '5 EUR' }, lea)
  assert.notEqual(astray.state, 'settled')
  assert.match(astray.reason ?? '', /is not a field of tasks in web/)
  assert.doesNotMatch((await shell.page(`/tasks/${web}`, ines)).text, /Print budget/)
})

// Whether a page's table draws a column of this label in its header.
const column = (html: string, label: string) => new RegExp(`<th\\b[^>]*>(?:\\s|<!--[^>]*-->|<button\\b[^>]*>)*${label}\\b`).test(html)

test('the tasks table draws each custom field as a column once a view shows it, kept by a saved view; a viewer who cannot read a task reads no value of it', async () => {
  // The table hides every custom field until a view shows it.
  const plain = await shell.page('/tasks?view=table', lea)
  assert.equal(plain.status, 200)
  assert.equal(column(plain.text, 'Estimate'), false)
  // Shown in the View panel, the address keeps it by the field's id, and
  // so does a saved view's, which carries its whole spec.
  for (const path of ['/tasks?view=table&hide=updated,created_by,updated_by', '/tasks?v=c-estimate&view=table&hide=updated,created_by,updated_by']) {
    const shown = await shell.page(path, lea)
    assert.equal(shown.status, 200, path)
    assert.ok(column(shown.text, 'Estimate'), path)
  }
  // Sofia reads Brand's tasks and so its print budget, filled on one;
  // Inès, who reads none of them, finds neither the field nor its value.
  const only = `/tasks?view=table&hide=&across=1&where=${encodeURIComponent(JSON.stringify([{ field: 'id', is: [brand] }]))}`
  const sofias = await shell.page(only, sofia)
  assert.ok(column(sofias.text, 'Print budget'))
  assert.match(sofias.text, /1\s200,00\s€/u)
  const outside = await shell.page(only, ines)
  assert.equal(outside.status, 200)
  // Web's estimate is a field of the tasks Inès reads; Brand's budget
  // is none, offered nowhere on the page.
  assert.match(outside.text, /Estimate/)
  assert.doesNotMatch(outside.text, /Print budget/)
  assert.doesNotMatch(outside.text, /1\s200,00/u)
})

// Web's tasks, each of whose estimates Léa fills, in the collection's
// order: the first is `web`, whose estimate is 3.
let webs: string[] = []
const where = (w: object[]) => `where=${encodeURIComponent(JSON.stringify(w))}`

test('the tasks filter and order by Web\'s estimate in SQL, both ways, a longer page continuing the order', async () => {
  webs = (await su.query<{ id: string }>(`SELECT id FROM task.task WHERE circle = 'web' ORDER BY length(id), id LIMIT 3`)).rows.map((r) => r.id)
  assert.equal(webs[0], web)
  for (const [id, value] of [[webs[1], '5'], [webs[2], '1']] as const) {
    const done = await shell.act(`/tasks/${id}`, 'fill', { field: 'fd-0001', type: 'number', value }, lea)
    assert.equal(done.state, 'settled', done.reason)
  }
  // Kept by its value, as any field's condition in the address.
  assert.deepEqual(await tasks(lea, where([{ field: 'fd-0001', is: ['3'] }])), [web])
  // Ordered by it as a number, either way, a row with none last, grouped
  // by nothing, where the tasks' own look groups them by project.
  const up = await tasks(lea, 'by=&sort=fd-0001')
  assert.deepEqual(up.slice(0, 3), [webs[2], web, webs[1]])
  const down = await tasks(lea, 'by=&sort=-fd-0001')
  assert.deepEqual(down.slice(0, 3), [webs[1], web, webs[2]])
  // A page of a hundred, and a longer one continuing its order.
  assert.equal(up.length, 100)
  const longer = await tasks(lea, 'by=&sort=fd-0001&n=200')
  assert.deepEqual(longer.slice(0, 100), up)
  assert.equal(longer.length, 200)
  // Cut in SQL, the next page continues the first.
  const sort = { field: 'fd-0001', dir: 'asc' as const }
  const first = (await read(await as(lea), customised(), { keep: { where: [], sort }, limit: 2 })).rows.map((r) => r.id)
  const next = (await read(await as(lea), customised(), { keep: { where: [], sort }, limit: 2, offset: 2 })).rows.map((r) => r.id)
  assert.deepEqual([...first, ...next], up.slice(0, 4))
})

test('the tasks group by a text field and by a day\'s month; Inès finds a task she cannot read in no group and no count', async () => {
  const phase = await shell.act(`/tasks/${web}`, 'define', { name: 'Phase', type: 'text' }, yusuf)
  assert.equal(phase.state, 'settled', phase.reason)
  const p = (await field('Phase')).id
  for (const [id, value] of [[web, 'design'], [webs[1], 'build']] as const) {
    const done = await shell.act(`/tasks/${id}`, 'fill', { field: p, type: 'text', value }, lea)
    assert.equal(done.state, 'settled', done.reason)
  }
  // Its groups in their order, a row with none last, each with its count.
  assert.deepEqual((await tasks(lea, `by=${p}`)).slice(0, 2), [webs[1], web])
  const phased = await read(await as(lea), customised(), { keep: { where: [], group: { field: p, values: [] } }, limit: 2 })
  assert.deepEqual(phased.rows.map((r) => r.id), [webs[1], web])
  assert.deepEqual([phased.groups.build, phased.groups.design], [1, 1])
  // A day groups by its month, and keeps the rows within its year.
  const run = await shell.act(`/tasks/${brand}`, 'define', { name: 'Print run', type: 'date' }, hugo)
  assert.equal(run.state, 'settled', run.reason)
  const d = (await field('Print run')).id
  const ran = await shell.act(`/tasks/${brand}`, 'fill', { field: d, type: 'date', value: '2026-11-20' }, sofia)
  assert.equal(ran.state, 'settled', ran.reason)
  assert.equal((await tasks(sofia, `by=${d}`))[0], brand)
  assert.deepEqual(await tasks(sofia, where([{ field: d, within: 'year' }])), [brand])
  // Inès reads no task of Brand's: asked of the read itself, past what
  // the shell offers her, its month holds nothing and no count finds it,
  // by its day or by its print budget, a sum as SQL reads it as text.
  const budget = (await field('Print budget')).id
  const both = [{ where: [{ field: d, is: ['2026-11-20'] }] }, { where: [{ field: budget, is: ['{"amount": 120000, "currency": "EUR"}'] }] }]
  const month = { field: d, values: [], month: true }
  const hers = await read(await as(ines), customised(), { keep: { where: [], group: month }, limit: 1, counts: both })
  assert.equal('2026-11' in hers.groups, false)
  assert.deepEqual(hers.counts, [0, 0])
  // Sofia's own read of the same finds it.
  const theirs = await read(await as(sofia), customised(), { keep: { where: [], group: month }, limit: 1, counts: both })
  assert.equal(theirs.groups['2026-11'], 1)
  assert.deepEqual(theirs.counts, [1, 1])
  // And the shell offers Inès neither field of Brand's.
  const outside = await shell.page(`/tasks?view=table&across=1&by=${d}`, ines)
  assert.doesNotMatch(outside.text, /Print run|Print budget/)
})
