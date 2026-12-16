import type { App } from '@cella/org-ui'
import { mounted, extend, lazy } from '@cella/org-ui'
import { distributions, distributionsTabs } from '@cella/org-returns/bindings'

// Its components, each fetched only by a route that draws it.
const Time = lazy(() => import('../../components/Time.svelte'))

// The graft's client side: how the work share's portion by time worked
// would divide, member by member, in the distribution's Split tab.
export const app: App = mounted('returns-timesheet', [], [
  extend(distributions, { page: { blocks: [{ tab: distributionsTabs.split, block: Time }] } }),
])
