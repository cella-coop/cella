import type { App } from '@cella/org-ui'
import type { Employed as Became } from '../../../shared/models/returns.ts'
import { mounted, extend, lazy } from '@cella/org-ui'
import { distributions, distributionsTabs, statements, statementsTabs } from '@cella/org-returns/bindings'
import { people, peopleTabs } from '@cella/org-person/bindings'

// Its components, each fetched only by a route that draws it.
const Employed = lazy(() => import('../../components/Employed.svelte'))
const Return = lazy(() => import('../../components/Return.svelte'))
const Statements = lazy(() => import('../../components/Statements.svelte'))

// The graft's client side: what a worker's part of the work share became,
// in their statement's Employed tab; a member's own statements, under Membership on their page; and a
// year's return to the federation, on the distribution's page.
export const app: App = mounted('account-membership-returns-transaction', [], [
  extend(statements, {
    page: {
      related: (e: Became | null) => (e?.entry ? [{ label: e.entry, sub: 'employed the part in shares', href: `/transactions/${e.entry}` }] : []),
      blocks: [{ tab: statementsTabs.employed, block: Employed }],
    },
  }),
  extend(distributions, {
    page: {
      blocks: [{ tab: distributionsTabs.return, block: Return }],
    },
  }),
  extend(people, {
    page: {
      blocks: [{ tab: peopleTabs.membership, block: Statements }],
    },
  }),
])
