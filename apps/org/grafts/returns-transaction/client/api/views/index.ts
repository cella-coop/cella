import type { App } from '@cella/org-ui'
import type { Posted, Entered } from '../../../shared/models/posted.ts'
import { mounted, extend, lazy } from '@cella/org-ui'
import { distributions } from '@cella/org-returns/bindings'
import { transactions } from '@cella/org-transaction/bindings'

// Its components, each fetched only by a route that draws it.
const Distribute = lazy(() => import('../../components/Distribute.svelte'))

// The graft's client side: the entry that posted a distribution, and
// distributing an approved split whose posting was refused; and on an
// entry's page, the distribution it posts.
export const app: App = mounted('returns-transaction', [], [
  extend(distributions, {
    page: {
      // An entry its reader cannot read, as a Ref they cannot read shows:
      // Restricted, linking nowhere.
      related: (p: Posted) =>
        !p.entry ? [] : p.entry.id ? [{ label: p.entry.id, sub: 'posted the split', href: `/transactions/${p.entry.id}` }] : [{ label: 'Restricted', sub: 'posted the split' }],
      actions: Distribute,
    },
  }),
  // What an entry posts, on its page: the distribution, linked to its
  // page, or Restricted where its reader cannot read it.
  extend(transactions, {
    page: {
      related: (p: Entered[]) =>
        p.map((x) => (x.distribution ? { label: x.distribution, sub: 'the split it posts', href: `/distributions/${x.distribution}` } : { label: 'Restricted', sub: 'the split it posts' })),
    },
  }),
])
