import type { App } from '@cella/org-ui'
import type { Posted, Entered } from '../../../shared/models/posting.ts'
import { mounted, extend, lazy } from '@cella/org-ui'
import { bills, billsTabs } from '@cella/org-bill/bindings'
import { transactions } from '@cella/org-transaction/bindings'

// What an entry does to the bill it posts, as the entry's page says it.
const says = { charge: 'the bill it charges', payment: 'the bill it pays' }

// Its components, each fetched only by a route that draws it.
const Books = lazy(() => import('../../components/Books.svelte'))

// The graft's client side: what a bill put in the books, in its Postings
// tab, and on an entry's page, the bill it posts.
export const app: App = mounted('bill-transaction', [], [
  extend(bills, {
    page: {
      // An entry its reader cannot read, as a Ref they cannot read shows:
      // Restricted, its event alone, linking nowhere.
      related: (p: Posted[]) => [
        ...[...new Map(p.filter((x) => x.entry).map((x) => [x.entry, x])).values()].map((x) => ({ label: x.entry ?? '', sub: x.event, href: `/transactions/${x.entry}` })),
        ...p.filter((x) => !x.entry).map((x) => ({ label: 'Restricted', sub: x.event })),
      ],
      blocks: [{ tab: billsTabs.postings, block: Books }],
    },
  }),
  // What an entry posts, on its page: the bill, linked to its page, or
  // Restricted where its reader cannot read it, its event alone.
  extend(transactions, {
    page: {
      related: (p: Entered[]) =>
        p.map((x) => (x.bill ? { label: x.bill, sub: says[x.event], href: `/bills/${x.bill}` } : { label: 'Restricted', sub: says[x.event] })),
    },
  }),
])
