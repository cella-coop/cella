import type { App } from '@cella/org-ui'
import { mounted, extend, lazy } from '@cella/org-ui'
import { distributions, distributionsTabs } from '@cella/org-returns/bindings'

// Its components, each fetched only by a route that draws it.
const Work = lazy(() => import('../../components/Work.svelte'))

// The graft's client side: a surplus's work share, member by member, on
// the distribution's Split tab.
export const app: App = mounted('payslip-returns', [], [
  extend(distributions, { page: { blocks: [{ tab: distributionsTabs.split, block: Work }] } }),
])
