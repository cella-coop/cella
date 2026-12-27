import { command, form, query } from '$app/server'
import { collection as call, index as indexed, offers as offering, offersWithin as offeringWithin, within as scoped } from '#lib/server/calls.ts'
import { action } from '#lib/server/slices.ts'
import { failed } from '#lib/server/write.ts'
import { item } from './item.remote.ts'
import { sent } from './sent.ts'
import { served } from './serve.ts'
import { answer, keyed, keyOf, onced, pairs, posted, written } from './write.ts'

// A collection's rows a page at a time, with its counts, its values and
// its about, as the `[collection]` page reads them.
export const collection = query(call.schema, (arg) => served((db, who) => call.run(db, arg, who)))

// A collection scoped to a record, as the record's tab lists it.
export const within = query(scoped.schema, (arg) => served((db, who) => scoped.run(db, arg, who)))

// What a collection's Filter offers and its View panel groups by, read
// once either opens, apart from its rows; and a record's tab's.
export const offers = query(offering.schema, (arg) => served((db, who) => offering.run(db, arg, who)))
export const offersWithin = query(offeringWithin.schema, (arg) => served((db, who) => offeringWithin.run(db, arg, who)))

// What the command menu searches: every item each collection indexes.
export const index = query(() => served((db) => indexed.run(db)))

// What a write on a collection's page or an item's may change, read again
// in its answer where the page reads it.
const touched = () => [collection, within, offers, offersWithin, item, index]

// What a body's own save may change: never a row another collection's
// Related jump counts, nor the record's own fields the index reads, only
// the body its own page already holds live; read again by every other
// write, since it may have moved what Related counts or what the
// command menu indexes. A save autosaves every idle pause (`Live` in
// core body's `hooks/live.ts`), so reading `item` again here, which reads
// every jump's count, would make every one of those an N+1 too.
const touchedByBody = () => [collection, within, offers, offersWithin, index]

// A write on a collection's page or an item's, by the write its
// collection's slices name, keyed by the collection, the item and the
// write (`write.for(key)`): its fields as the form posts them, and the
// idempotency key it goes with where the page keeps it (`keyOf`).
export const write = form('unchecked', async (data: Record<string, unknown>) => {
  const key = keyed(data.id, ['collection'], ['id'])
  if (typeof key === 'string') {
    return failed(400, key)
  }
  const { collection: name, id } = key.at
  const fields = posted(data)
  return answer(await written(action(name!, key.write), key.write, fields, id, onced(keyOf(data), key, fields)), touched())
})

// The same write posted without a form, by a page's script: a dropped
// card's move, an agenda's, a document's edit, or a body's own autosave,
// named by its resolved action's permission, every feat's body save
// labelled `<feat>:body:save…`; or a plural command's call, its items
// each its fields and its record, run as one call (architecture/record-changes.md,
// "Plural calls").
export const send = command(sent, async (given) => {
  const name = given.write
  const key = keyed({ at: given.at, write: name }, ['collection'], ['id'])
  if (typeof key === 'string') {
    return failed(400, key)
  }
  const act = action(key.at.collection!, name)
  const data = 'fields' in given ? pairs(given.fields) : { items: given.items.map((i) => ({ fields: pairs(i.fields), id: i.id })), atomic: given.atomic }
  return answer(await written(act, name, data, key.at.id, onced(given.key, key, data)), act?.op.includes(':body:save') ? touchedByBody() : touched())
})
