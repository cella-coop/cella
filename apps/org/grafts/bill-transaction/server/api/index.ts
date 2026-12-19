// The graft's writes: a bill event and its posting, in one write; its
// reads, and its slice, which the shell mounts.
import { plural, type Slice } from '@cella/org-db'
import { forms } from '@cella/org-bill/api'
import { approve, pay } from './writes.ts'
import { postings, posts } from '../drivers/pg/posting.ts'
import { contract } from './contract.ts'

export { approve, pay } from './writes.ts'
export { postings, posts } from '../drivers/pg/posting.ts'
export { against } from '../drivers/pg/replay.ts'

// A bill's postings on its page, and its approval and payment replaced by
// the writes that post them to the books in the same verdict.
export const slice: Slice = {
  name: 'bill-transaction',
  queries: contract,
  extends: {
    bills: {
      item: async (db, id) => (await postings(db, [id]))[0],
      actions: {
        approve: plural('bill:bill:approve', (_, id) => forms.act(id ?? ''), approve, forms.acted),
        pay: plural('bill:bill:pay', (_, id) => forms.act(id ?? ''), pay, forms.acted),
      },
    },
    // What a journal entry posts, on its page, read from the entry's side.
    transactions: { item: async (db, id) => (await posts(db, [id]))[0] },
  },
}
