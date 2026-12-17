import type { App } from '@cella/org-ui'
import type { Account } from '../../../shared/models/draw.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { mounted, extend, lazy } from '@cella/org-ui'
import { people, peopleTabs } from '@cella/org-person/bindings'

// Its components, each fetched only by a route that draws it.
const Draws = lazy(() => import('../../components/Draws.svelte'))
const Paid = lazy(() => import('../../components/Paid.svelte'))

// The graft's client side: a member's capital paid in and out and their
// draws, under Own and decide on their page, and the entry that
// subscribed it.
export const app: App = mounted('account-membership-transaction', [], [
  extend(people, {
    page: {
      related: (a: Account) => (a.subscribed ? [{ label: a.subscribed, sub: 'subscribed the capital', href: `/transactions/${a.subscribed}` }] : []),
      blocks: [
        { tab: peopleTabs.membership, block: Paid },
        { tab: peopleTabs.membership, block: Draws },
      ],
      // Paying the next repayment shows it repaid at once, by its own
      // evolve.
      intends: intended,
    },
  }),
])
