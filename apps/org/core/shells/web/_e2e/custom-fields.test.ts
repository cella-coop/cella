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
// Brand's field nor its value there. Fields are read behind the
// record's own read (field's index.md, "Reads"). Run by `cella test e2e custom-fields`.
// covers: task

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { Shell } from './serve.ts'

const su = new pg.Client()
const shell = new Shell(su)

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
})

after(async () => {
  await shell.stop()
  await su.end()
})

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
