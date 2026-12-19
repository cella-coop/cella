import type { App } from '@cella/org-ui'
import type { Posted, Entered } from '../../../shared/models/posting.ts'
import { mounted, extend, lazy } from '@cella/org-ui'
import { invoices, invoicesTabs } from '@cella/org-invoice/bindings'
import { transactions } from '@cella/org-transaction/bindings'

// What an entry does to the invoice it posts, as the entry's page says it.
const says = { issue: 'the invoice it issues', payment: 'a payment of the invoice', void: 'the invoice it voids' }

// Its components, each fetched only by a route that draws it.
const Books = lazy(() => import('../../components/Books.svelte'))

// The graft's client side: what an invoice put in the books, and the
// payment and void forms whose writes post, in its Postings tab; and on
// an entry's page, the invoice it posts.
export const app: App = mounted('invoice-transaction', [], [
  extend(invoices, {
    page: {
      // An entry its reader cannot read, as a Ref they cannot read shows:
      // Restricted, its event alone, linking nowhere.
      related: (p: Posted[]) => [
        ...[...new Map(p.filter((x) => x.entry).map((x) => [x.entry, x])).values()].map((x) => ({ label: x.entry ?? '', sub: x.event, href: `/transactions/${x.entry}` })),
        ...p.filter((x) => !x.entry).map((x) => ({ label: 'Restricted', sub: x.event })),
      ],
      blocks: [{ tab: invoicesTabs.postings, block: Books }],
    },
  }),
  // What an entry posts, on its page: the invoice, linked to its page, or
  // Restricted where its reader cannot read it, its event alone.
  extend(transactions, {
    page: {
      related: (p: Entered[]) =>
        p.map((x) => (x.invoice ? { label: x.invoice, sub: says[x.event], href: `/invoices/${x.invoice}` } : { label: 'Restricted', sub: says[x.event] })),
    },
  }),
])
