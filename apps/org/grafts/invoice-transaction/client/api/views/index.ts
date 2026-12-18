import type { App } from '@cella/org-ui'
import type { Posted } from '../../../shared/models/posting.ts'
import { mounted, extend, lazy } from '@cella/org-ui'
import { invoices, invoicesTabs } from '@cella/org-invoice/bindings'

// Its components, each fetched only by a route that draws it.
const Books = lazy(() => import('../../components/Books.svelte'))

// The graft's client side: what an invoice put in the books, and the
// payment and void forms whose writes post, in its Postings tab.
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
])
