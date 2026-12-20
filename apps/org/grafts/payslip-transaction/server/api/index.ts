// The graft's writes: a run's approval and payment with their postings,
// each in one write; its reads, and its slice, which the shell mounts.
import { plural, type Slice } from '@cella/org-db'
import { ran, run } from '@cella/org-payslip/api'
import { approveRun, payRun } from './writes.ts'
import { postings, posts } from '../drivers/pg/posting.ts'
import { contract } from './contract.ts'

export { approveRun, payRun } from './writes.ts'
export { postings, posts } from '../drivers/pg/posting.ts'
export { against } from '../drivers/pg/replay.ts'

export const slice: Slice = {
  name: 'payslip-transaction',
  queries: contract,
  extends: {
    payslips: {
      item: async (db, id) => (await postings(db, [id]))[0],
      actions: {
        approve: plural('payslip:run:approve', (form, id) => run(form, id), approveRun, ran),
        pay: plural('payslip:run:pay', (form, id) => run(form, id), payRun, ran),
      },
    },
    // What a journal entry posts, on its page, read from the entry's side.
    transactions: { item: async (db, id) => (await posts(db, [id]))[0] },
  },
}
