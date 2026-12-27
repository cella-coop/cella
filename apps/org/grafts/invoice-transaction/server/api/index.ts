// The graft's writes: an invoice event and its posting, in one write; its
// reads, and its slice, which the shell mounts.
import { plural, type Slice } from '@cella/org-db'
import { forms } from '@cella/org-invoice/api'
import { annul, issue, payment } from './writes.ts'
import { postings, posts } from '../drivers/pg/posting.ts'
import { invoices } from './importers/invoices.ts'
import { ubl } from './importers/ubl.ts'
import { contract } from './contract.ts'

export { annul as void, issue, payment } from './writes.ts'
export { postings, posts } from '../drivers/pg/posting.ts'
export { against } from '../drivers/pg/replay.ts'

// An invoice's postings on its page, and its issue, payments and void
// replaced by the writes that post them to the books in the same verdict;
// and invoices imported to issue, each posted.
export const slice: Slice = {
  name: 'invoice-transaction',
  queries: contract,
  imports: { invoices, ubl },
  extends: {
    invoices: {
      item: async (db, id) => (await postings(db, [id]))[0],
      actions: {
        issue: plural('invoice:invoice:issue', (form) => forms.issue(form), issue, forms.issued),
        payment: plural('invoice:invoice:payment', (form, id) => forms.payment(form, id ?? ''), payment, forms.paid),
        void: plural('invoice:invoice:void', (form, id) => forms.voiding(form, id ?? ''), annul, forms.voided),
      },
    },
    // What a journal entry posts, on its page, read from the entry's side.
    transactions: { item: async (db, id) => (await posts(db, [id]))[0] },
  },
}
