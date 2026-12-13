import type { App } from '@cella/org-ui'
import type { Employed as Became } from '../../../shared/models/returns.ts'
import { lazy } from '@cella/org-ui'

// Its components, each fetched only by a route that draws it.
const Employed = lazy(() => import('../../components/Employed.svelte'))
const Return = lazy(() => import('../../components/Return.svelte'))
const Statements = lazy(() => import('../../components/Statements.svelte'))

// The graft's client side: what a worker's part of the work share became,
// in their statement's Employed tab; a member's own statements, under Membership on their page; and a
// year's return to the federation, on the distribution's page.
export const app: App = {
  name: 'account-membership-returns-transaction',
  extends: {
    statements: {
      page: {
        related: (e: Became | null) => (e?.entry ? [{ label: e.entry, sub: 'employed the part in shares', href: `/transactions/${e.entry}` }] : []),
        blocks: [{ tab: 'employed', block: Employed }],
      },
    },
    distributions: {
      page: {
        blocks: [{ tab: 'return', block: Return }],
      },
    },
    people: {
      page: {
        blocks: [{ tab: 'membership', block: Statements }],
      },
    },
  },
}
