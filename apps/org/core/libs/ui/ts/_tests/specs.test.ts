// Core's four view specs: a slice declares its views as handles, a
// collection, its page, its card and its dashboard, and the shell mounts
// them into the App it renders, the same for every slice; a page, a card
// or a dashboard of a collection the slice does not declare, a collection
// declared twice and a second page of one are refused by name. Run by
// `cella test slice ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Component } from 'svelte'
import { card, collection, dashboard, extend, mounted, page, tabs, type Placed, type Scoped } from '../src/models/view.ts'

const icon = {} as Component<any>
const notes = collection<{ id: string; title: string }>('notes', {
  title: 'Notes',
  icon,
  columns: [{ key: 'title', label: 'Title', value: (n) => n.title }],
  look: { layout: 'board', by: 'status' },
})
const notePage = page<{ title: string }>(notes, { eyebrow: 'Note', title: (n) => n.title })

test('each handle mounts by its spec: the view, its page, its card as the look\'s cards and its dashboard as its views', () => {
  const views = [{ id: 'mine', name: 'Mine' }]
  const app = mounted('note', [notes, notePage, card(notes, ['title']), dashboard(notes, views)])
  assert.equal(app.name, 'note')
  assert.deepEqual(Object.keys(app.collections ?? {}), ['notes'])
  const owned = app.collections!.notes
  assert.equal(owned.page, notePage.page)
  assert.equal(owned.view.title, 'Notes')
  assert.deepEqual(owned.view.look, { layout: 'board', by: 'status', cards: ['title'] })
  assert.equal(owned.view.views, views)
  assert.equal(notes.view.look?.cards, undefined, "mounting leaves the collection's own handle as declared")
})

test('a collection alone mounts with no page, as one that only lists', () => {
  assert.deepEqual(mounted('note', [notes]).collections, { notes: { view: notes.view } })
})

test('the collections of others it extends mount beside its own, each by its handle, as it exports them', () => {
  const people = collection('people', { title: 'People', icon, columns: [] })
  const added = { columns: [] }
  assert.deepEqual(mounted('note', [notes], [extend(people, added)]).extends, { people: added })
  assert.equal(mounted('note', [notes]).extends, undefined)
  // @ts-expect-error: a collection extended by its name, a string, is no handle
  extend('people', added)
})

test('a second extension of one collection is refused by name', () => {
  const people = collection('people', { title: 'People', icon, columns: [] })
  assert.throws(() => mounted('note', [], [extend(people, {}), extend(people, {})]), /note extends the collection people twice: extend it once/)
})

test('a tab lists another collection by its handle, never by a string, and is named by its own', () => {
  const tasks = collection('tasks', { title: 'Tasks', icon, columns: [] })
  const projectsTabs = tabs({ overview: 'Overview', tasks: 'Tasks' })
  const scoped: Scoped = { tab: projectsTabs.tasks, collection: tasks }
  assert.equal(scoped.collection.name, 'tasks')
  // @ts-expect-error: a collection named by a string
  const named: Scoped = { tab: projectsTabs.tasks, collection: 'tasks' }
  assert.ok(named)
  // @ts-expect-error: a tab named by a string
  const unhandled: Scoped = { tab: 'tasks', collection: tasks }
  assert.ok(unhandled)
})

test("a page's tabs are handles by their ids, each its label, which a block names", () => {
  const projectsTabs = tabs({ overview: 'Overview', budget: 'Budget' })
  assert.deepEqual(Object.values(projectsTabs), [
    { id: 'overview', label: 'Overview' },
    { id: 'budget', label: 'Budget' },
  ])
  const placed: Placed = { tab: projectsTabs.budget, block: icon }
  assert.ok(placed)
  // @ts-expect-error: a block's tab named by a string
  const unhandled: Placed = { tab: 'budget', block: icon }
  assert.ok(unhandled)
  // @ts-expect-error: a tab the page does not declare
  assert.equal(projectsTabs.ledger, undefined)
})

test('its settings pages mount beside its views, as it exports them', () => {
  const settings = { account: { subgroup: 'Personal' as const, title: 'Account', icon, block: icon } }
  assert.equal(mounted('note', [notes], undefined, settings).settings, settings)
  assert.equal(mounted('note', [notes]).settings, undefined)
})

test('a page of a collection the slice does not declare is refused by name', () => {
  assert.throws(() => mounted('note', [notePage]), /note declares a page of notes, a collection it does not declare among its views/)
})

test('a collection declared twice, and a second page of one, are refused by name', () => {
  assert.throws(() => mounted('note', [notes, collection('notes', notes.view)]), /note declares the collection notes twice/)
  assert.throws(() => mounted('note', [notes, notePage, page(notes, notePage.page)]), /note declares a second page of notes/)
})
