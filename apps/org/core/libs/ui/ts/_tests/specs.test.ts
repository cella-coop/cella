// Core's four view specs: a slice declares its views as handles, a
// collection, its page, its card and its dashboard, and the shell mounts
// them into the App it renders, the same for every slice; a page, a card
// or a dashboard of a collection the slice does not declare, a collection
// declared twice and a second page of one are refused by name. Run by
// `cella test slice ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Component } from 'svelte'
import { plug, socket, type Socket } from '../src/models/plugins.ts'
import { card, collection, dashboard, extend, mounted, page, tabs, type CollectionHandle, type Placed, type Scoped } from '../src/models/view.ts'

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
  assert.throws(() => extend('people', added), /is no handle core made/)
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
  assert.deepEqual(Object.values(projectsTabs).map(({ id, label }) => ({ id, label })), [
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

test('a handle written by hand or copied is no handle: only its constructor makes one, and what takes it refuses another', () => {
  const people = collection('people', { title: 'People', icon, columns: [] })
  const view = people.view
  assert.ok(extend(people, {}))
  const made = /is no handle core made, but one written by hand or copied from another's parts/
  // @ts-expect-error: a collection's handle written as a literal
  assert.throws(() => extend({ spec: 'collection', name: 'people', view }, {}), made)
  // @ts-expect-error: a collection's handle rebuilt from a handle's parts is no handle
  assert.throws(() => extend({ spec: people.spec, name: people.name, view: people.view }, {}), made)
  // @ts-expect-error: a collection's handle spread with another name is no handle
  const forged: CollectionHandle = { ...people, name: 'foreign' }
  assert.throws(() => extend(forged, {}), made)
  assert.throws(() => mounted('note', [forged]), made)
  assert.throws(() => mounted('note', [notes], [{ spec: 'extension', collection: forged, added: {} }]), made)
  // @ts-expect-error: a page's handle spread onto another collection is no handle
  assert.throws(() => mounted('note', [notes, { ...notePage, collection: notes }]), made)
  // @ts-expect-error: a page's handle written as a literal
  assert.throws(() => mounted('note', [notes, { spec: 'page', collection: notes, page: notePage.page }]), made)
  // @ts-expect-error: a card's handle written as a literal
  assert.throws(() => mounted('note', [notes, { spec: 'card', collection: notes, fields: ['title'] }]), made)
  // @ts-expect-error: a dashboard's handle written as a literal
  assert.throws(() => mounted('note', [notes, { spec: 'dashboard', collection: notes, views: [] }]), made)
  // @ts-expect-error: a page of a collection spread from another's is no handle
  assert.throws(() => page({ ...people, name: 'foreign' }, notePage.page), made)
  assert.throws(() => {
    // @ts-expect-error: a handle is read-only, and frozen
    people.name = 'foreign'
  }, TypeError)
  assert.throws(() => new (people.constructor as new (name: string, v: typeof view) => unknown)('foreign', view), /made only by core's constructors/)
  const hours = socket<{ person: string }>('employment', 'hours')
  assert.ok(plug(hours, icon))
  // @ts-expect-error: a socket written as a literal
  assert.throws(() => plug({ feat: 'employment', name: 'hours' }, icon), made)
  // @ts-expect-error: a socket spread with another name is no handle
  assert.throws(() => plug({ ...hours, name: 'minutes' }, icon), made)
  const projectsTabs = tabs({ overview: 'Overview', tasks: 'Tasks' })
  assert.ok({ tab: projectsTabs.tasks, block: icon } satisfies Placed)
  // @ts-expect-error: a tab written as a literal
  const written: Placed = { tab: { id: 'tasks', label: 'Tasks' }, block: icon }
  assert.ok(written)
  // @ts-expect-error: a tab spread with another id is no handle
  const copied: Placed = { tab: { ...projectsTabs.tasks, id: 'ledger' }, block: icon }
  assert.ok(copied)
})

test('a handle core made of one kind, cast to another, is refused where that kind is taken', () => {
  const hours = socket<{ person: string }>('employment', 'hours')
  const tasks = tabs({ overview: 'Overview', tasks: 'Tasks' }).tasks
  const asCollection = (h: unknown) => h as CollectionHandle
  assert.throws(() => plug(notes as unknown as Socket, icon), /the socket a plug fills is a collection handle core made, not a socket/)
  assert.throws(() => plug(tasks as unknown as Socket, icon), /is a tab core made, not a socket/)
  assert.throws(() => extend(asCollection(hours), {}), /the collection an extension extends is a socket core made, not a collection handle/)
  assert.throws(() => extend(asCollection(notePage), {}), /is a page handle core made, not a collection handle/)
  assert.throws(() => page(asCollection(hours), notePage.page), /the collection a page is of is a socket core made, not a collection handle/)
  assert.throws(() => card(asCollection(tasks), ['title']), /the collection a card is of is a tab core made, not a collection handle/)
  assert.throws(() => dashboard(asCollection(card(notes, ['title'])), []), /the collection a dashboard is of is a card handle core made, not a collection handle/)
  const views = /a view note declares is a (socket|tab) core made, not a collection handle or page handle or card handle or dashboard handle/
  assert.throws(() => mounted('note', [asCollection(hours)]), views)
  assert.throws(() => mounted('note', [notes, asCollection(tasks)]), views)
  assert.throws(() => mounted('note', [notes], [{ spec: 'extension', collection: asCollection(hours), added: {} }]), /the collection note extends is a socket core made, not a collection handle/)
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
