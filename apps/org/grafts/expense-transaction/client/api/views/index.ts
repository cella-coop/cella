import type { App } from '@cella/org-ui'
import type { Posted } from '../../../shared/models/posting.ts'
import { mounted, extend, lazy } from '@cella/org-ui'
import { expenses, expensesTabs } from '@cella/org-expense/bindings'

// Its components, each fetched only by a route that draws it.
const Books = lazy(() => import('../../components/Books.svelte'))

// The graft's client side: what an expense put in the books, in its
// Postings tab.
export const app: App = mounted('expense-transaction', [], [
  extend(expenses, {
    page: {
      related: (p: Posted[]) =>
        [...new Map(p.map((x) => [x.entry, x])).values()].map((x) => ({ label: x.entry, sub: x.event, href: `/transactions/${x.entry}` })),
      blocks: [{ tab: expensesTabs.postings, block: Books }],
    },
  }),
])
