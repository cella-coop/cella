import type { App } from '@cella/org-ui'
import type { Posted } from '../../../shared/models/posting.ts'
import { lazy } from '@cella/org-ui'

// Its components, each fetched only by a route that draws it.
const Books = lazy(() => import('../../components/Books.svelte'))

// The graft's client side: what an invoice put in the books, and the
// payment and void forms whose writes post, in its Postings tab.
export const app: App = {
  name: 'invoice-transaction',
  extends: {
    invoices: {
      page: {
        related: (p: Posted[]) =>
          [...new Map(p.map((x) => [x.entry, x])).values()].map((x) => ({ label: x.entry, sub: x.event, href: `/transactions/${x.entry}` })),
        blocks: [{ tab: 'postings', block: Books }],
      },
    },
  },
}
