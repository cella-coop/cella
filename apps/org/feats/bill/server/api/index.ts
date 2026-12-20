// The feat's public writes, POST /api/bill/<op> once the server exists,
// the write specs and form readers a graft composes, its reads, and its
// slice, which the shell mounts.
import { plural, type Slice } from '@cella/org-db'
import { approve, pay, record } from './writes.ts'
import { bill, bills, listing, offered } from '../drivers/pg/bill.ts'
import * as forms from './forms.ts'
import { contract } from './contract.ts'
import { queries } from './queries.ts'
import { bodyActions, bodyMount, withBody } from './body.ts'

export { approve, approving, pay, paying, record, recording, saveBody } from './writes.ts'
export { bill, bills } from '../drivers/pg/bill.ts'
export { against } from '../drivers/pg/replay.ts'
export * as forms from './forms.ts'

// The bills, a new one recorded, and on a bill's page approving and paying
// it. A graft that posts a bill to the books replaces approve and pay with
// its own, which run these in the same transaction.
export const slice: Slice = {
  name: 'bill',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs).
  public: ['bill:bill:approve', 'bill:bill:pay'],
  queries: { ...contract, ...queries },
  collections: {
    bills: {
      list: listing,
      about: offered,
      item: withBody(async (db, id) => (await bill(db, [id]))[0] ?? null),
      index: async (db) => (await bills(db)).map((b) => ({ id: b.id, title: `${b.supplier}, ${b.reference}`, sub: `${b.id}, ${b.label}` })),
      body: bodyMount,
      actions: {
        ...bodyActions,
        record: plural('bill:bill:record', (form) => forms.record(form), record, forms.recorded),
        approve: plural('bill:bill:approve', (_, id) => forms.act(id ?? ''), approve, forms.acted),
        pay: plural('bill:bill:pay', (_, id) => forms.act(id ?? ''), pay, forms.acted),
      },
    },
  },
}
