import type { App } from '@cella/org-ui'
import type { Posted } from '../../../shared/models/posting.ts'
import { mounted, extend, lazy } from '@cella/org-ui'
import { bills, billsTabs } from '@cella/org-bill/bindings'

// Its components, each fetched only by a route that draws it.
const Books = lazy(() => import('../../components/Books.svelte'))

// The graft's client side: what a bill put in the books, in its Postings
// tab.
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
])
