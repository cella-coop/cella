import type { App } from '@cella/org-ui'
import type { Account } from '../../../shared/models/draw.ts'
import { lazy } from '@cella/org-ui'

// Its components, each fetched only by a route that draws it.
const Draws = lazy(() => import('../../components/Draws.svelte'))
const Paid = lazy(() => import('../../components/Paid.svelte'))

// The graft's client side: a member's capital paid in and out and their
// draws, under Own and decide on their page, and the entry that
// subscribed it.
export const app: App = {
  name: 'account-membership-transaction',
  extends: {
    people: {
      page: {
        related: (a: Account) => (a.subscribed ? [{ label: a.subscribed, sub: 'subscribed the capital', href: `/transactions/${a.subscribed}` }] : []),
        blocks: [
          { tab: 'membership', block: Paid },
          { tab: 'membership', block: Draws },
        ],
      },
    },
  },
}
