// The graft's writes, POST /api/contact-invoice/<op> once the server exists,
// its reads, and its slice, which the shell mounts.
import { plural, type FormFields, type Slice } from '@cella/org-db'
import { linkBilling } from './writes.ts'
import { billed, bills, contactOf, standing } from '../drivers/pg/billing.ts'
import { contract } from './contract.ts'

export { linkBilling } from './writes.ts'
export { billed, bills, contactOf, standing } from '../drivers/pg/billing.ts'
export { against } from '../drivers/pg/replay.ts'

// Naming whom an invoice bills posts the contact.
const linked = { contact: { kind: 'text', required: true } } as const satisfies FormFields

// The billing on both sides: whom an invoice bills, and linking it; what a
// contact owes, and the invoices that bill it.
export const slice: Slice = {
  name: 'contact-invoice',
  queries: contract,
  extends: {
    invoices: {
      list: contactOf,
      item: async (db, id) => (await billed(db, [id]))[0],
      actions: {
        link: plural('contact-invoice:billing:link', (form, id) => ({ invoice: id ?? '', contact: form.get('contact') }), linkBilling, linked),
      },
    },
    contacts: {
      list: standing,
      item: async (db, id) => (await bills(db, [id]))[0],
    },
  },
}
