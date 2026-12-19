// The graft's writes: an expense's approval and reimbursement with their
// postings, each in one write; its reads, and its slice, which the shell
// mounts.
import { plural, type FormFields, type Slice } from '@cella/org-db'
import { approve, reimburse } from './writes.ts'
import { postings, posts } from '../drivers/pg/posting.ts'
import { contract } from './contract.ts'

export { approve, reimburse } from './writes.ts'
export { postings, posts } from '../drivers/pg/posting.ts'
export { against } from '../drivers/pg/replay.ts'

// An approval or a reimbursement reads no field: its record is the
// expense.
const recorded = {} as const satisfies FormFields

export const slice: Slice = {
  name: 'expense-transaction',
  queries: contract,
  extends: {
    expenses: {
      item: async (db, id) => (await postings(db, [id]))[0],
      actions: {
        approve: plural('expense:expense:approve', (_, id) => ({ expense: id ?? '' }), approve, recorded),
        reimburse: plural('expense:expense:reimburse', (_, id) => ({ expense: id ?? '' }), reimburse, recorded),
      },
    },
    // What a journal entry posts, on its page, read from the entry's side.
    transactions: { item: async (db, id) => (await posts(db, [id]))[0] },
  },
}
