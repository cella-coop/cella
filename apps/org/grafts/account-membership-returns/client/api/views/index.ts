import type { App } from '@cella/org-ui'
import type { Named } from '../../../shared/models/split.ts'
import { mounted, extend, lazy } from '@cella/org-ui'
import { people, peopleTabs } from '@cella/org-person/bindings'
import { statements } from '@cella/org-returns/bindings'

// Its components, each fetched only by a route that draws it.
const Shares = lazy(() => import('../../components/Shares.svelte'))

// The graft's client side: whose a statement is, and, on a member's page,
// how the work share divides and what of it buys an associate shares.
export const app: App = mounted('account-membership-returns', [], [
  extend(statements, {
    page: {
      properties: (m: Named | null) => (m ? [{ label: 'Member', value: m.name, href: `/people/${m.member}` }] : []),
    },
  }),
  extend(people, {
    page: {
      blocks: [{ tab: peopleTabs.membership, block: Shares }],
    },
  }),
])
