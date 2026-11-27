// The feat's public writes, POST /api/transaction/<op> once the server
// exists. `record` and the write specs let a graft post an entry inside its
// own write's transaction. Its reads, and its slice, which the shell mounts.
import type { Slice } from '@cella/org-db'
import { entry, journal, listing } from '../drivers/pg/journal.ts'
import { contract } from './contract.ts'
import { queries } from './queries.ts'
import { bodyActions, bodyMount, withBody } from './body.ts'

export { adjust, adjusting, codes, logged, pay, paying, post, posting, record, saveBody } from './writes.ts'
export { entry, journal } from '../drivers/pg/journal.ts'
export { against } from '../drivers/pg/replay.ts'
export { file, hmrc, mtd, vatReturn, type Grant } from './filing.ts'
export { accounts, ixbrl } from './accounts.ts'

// The journal, as the shell's transactions. Posting through the shell is
// not offered yet: the pilot's entries come from invoices, through the
// invoice-transaction graft.
export const slice: Slice = {
  name: 'transaction',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs).
  public: ['transaction:transaction:adjust', 'transaction:transaction:post'],
  queries: { ...contract, ...queries },
  collections: {
    transactions: {
      list: listing,
      item: withBody(async (db, id) => (await entry(db, [id]))[0] ?? null),
      index: async (db) => (await journal(db)).map((e) => ({ id: e.id, title: e.id, sub: e.label })),
      body: bodyMount,
      actions: {
        ...bodyActions,
      },
    },
  },
}
