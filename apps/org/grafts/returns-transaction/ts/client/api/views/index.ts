import type { App } from '@cella/org-ui'
import type { Posted } from '../../../shared/models/posted.ts'
import { lazy } from '@cella/org-ui'

// Its components, each fetched only by a route that draws it.
const Distribute = lazy(() => import('../../components/Distribute.svelte'))

// The graft's client side: the entry that posted a distribution, and
// distributing an approved split whose posting was refused.
export const app: App = {
  name: 'returns-transaction',
  extends: {
    distributions: {
      page: {
        related: (p: Posted) => (p.entry ? [{ label: p.entry, sub: 'posted the split', href: `/transactions/${p.entry}` }] : []),
        actions: Distribute,
      },
    },
  },
}
