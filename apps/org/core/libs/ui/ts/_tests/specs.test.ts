// Core's four view specs: a slice declares its views as handles, a
// collection, its page, its card and its dashboard, and the shell mounts
// them into the App it renders, the same for every slice; a page, a card
// or a dashboard of a collection the slice does not declare, a collection
// declared twice and a second page of one are refused by name. Run by
// `cella test slice ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Component } from 'svelte'
import { card, collection, dashboard, mounted, page } from '../src/models/view.ts'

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

test('the collections of others it extends mount beside its own, as it exports them', () => {
  const extensions = { people: {} }
  assert.equal(mounted('note', [notes], extensions).extends, extensions)
  assert.equal(mounted('note', [notes]).extends, undefined)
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
