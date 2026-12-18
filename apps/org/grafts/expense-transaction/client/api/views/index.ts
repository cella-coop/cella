import type { App } from '@cella/org-ui'
import type { Posted, Entered } from '../../../shared/models/posting.ts'
import { mounted, extend, lazy } from '@cella/org-ui'
import { expenses, expensesTabs } from '@cella/org-expense/bindings'
import { transactions } from '@cella/org-transaction/bindings'

// What an entry does to the expense it posts, as the entry's page says it.
const says = { charge: 'the expense it charges', payment: 'the expense it reimburses' }

// Its components, each fetched only by a route that draws it.
const Books = lazy(() => import('../../components/Books.svelte'))

// The graft's client side: what an expense put in the books, in its
// Postings tab, and on an entry's page, the expense it posts.
export const app: App = mounted('expense-transaction', [], [
  extend(expenses, {
    page: {
      // An entry its reader cannot read, as a Ref they cannot read shows:
      // Restricted, its event alone, linking nowhere.
      related: (p: Posted[]) => [
        ...[...new Map(p.filter((x) => x.entry).map((x) => [x.entry, x])).values()].map((x) => ({ label: x.entry ?? '', sub: x.event, href: `/transactions/${x.entry}` })),
        ...p.filter((x) => !x.entry).map((x) => ({ label: 'Restricted', sub: x.event })),
      ],
      blocks: [{ tab: expensesTabs.postings, block: Books }],
    },
  }),
  // What an entry posts, on its page: the expense, linked to its page, or
  // Restricted where its reader cannot read it, its event alone.
  extend(transactions, {
    page: {
      related: (p: Entered[]) =>
        p.map((x) => (x.expense ? { label: x.expense, sub: says[x.event], href: `/expenses/${x.expense}` } : { label: 'Restricted', sub: says[x.event] })),
    },
  }),
])
