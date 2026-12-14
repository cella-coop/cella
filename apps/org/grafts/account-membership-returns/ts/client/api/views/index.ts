import type { App } from '@cella/org-ui'
import type { Named } from '../../../shared/models/split.ts'
import { lazy } from '@cella/org-ui'

// Its components, each fetched only by a route that draws it.
const Shares = lazy(() => import('../../components/Shares.svelte'))

// The graft's client side: whose a statement is, and, on a member's page,
// how the work share divides and what of it buys an associate shares.
export const app: App = {
  name: 'account-membership-returns',
  extends: {
    statements: {
      page: {
        properties: (m: Named | null) => (m ? [{ label: 'Member', value: m.name, href: `/people/${m.member}` }] : []),
      },
    },
    people: {
      page: {
        blocks: [{ tab: 'membership', block: Shares }],
      },
    },
  },
}
