// The graft's writes: an expense's approval and reimbursement with their
// postings, each in one write; its reads, and its slice, which the shell
// mounts.
import { plural, type Slice } from '@cella/org-db'
import { approve, reimburse } from './writes.ts'
import { postings, posts } from '../drivers/pg/posting.ts'
import { contract } from './contract.ts'

export { approve, reimburse } from './writes.ts'
export { postings, posts } from '../drivers/pg/posting.ts'
export { against } from '../drivers/pg/replay.ts'

export const slice: Slice = {
  name: 'expense-transaction',
  queries: contract,
  extends: {
    expenses: {
      item: async (db, id) => (await postings(db, [id]))[0],
      actions: {
        approve: plural('expense:expense:approve', (_, id) => ({ expense: id ?? '' }), approve),
        reimburse: plural('expense:expense:reimburse', (_, id) => ({ expense: id ?? '' }), reimburse),
      },
    },
    // What a journal entry posts, on its page, read from the entry's side.
    transactions: { item: async (db, id) => (await posts(db, [id]))[0] },
  },
}
