// The graft's writes, POST /api/invoice-project/<op> once the server
// exists, its reads, and its slice, which the shell mounts.
import { plural, type FormFields, type Slice } from '@cella/org-db'
import { linkInvoice } from './writes.ts'
import { charged, invoiced, invoicedBy, projectOf } from '../drivers/pg/charge.ts'
import { contract } from './contract.ts'

export { linkInvoice } from './writes.ts'
export { charged, invoiced, invoicedBy, projectOf } from '../drivers/pg/charge.ts'
export { against } from '../drivers/pg/replay.ts'

// Naming an invoice's project posts the project it bills.
const charging = { project: { kind: 'text', required: true } } as const satisfies FormFields

// The project an invoice bills, and naming it; a project's invoices and
// what they invoiced.
export const slice: Slice = {
  name: 'invoice-project',
  queries: contract,
  extends: {
    invoices: {
      list: projectOf,
      item: async (db, id) => (await charged(db, [id]))[0],
      actions: {
        // Named apart from contact-invoice's `link`, which the same page offers.
        charge: plural('invoice-project:invoice:link', (form, id) => ({ invoice: id ?? '', project: form.get('project') }), linkInvoice, charging),
      },
    },
    projects: {
      list: invoicedBy,
      item: async (db, id) => (await invoiced(db, [id]))[0],
    },
  },
}
