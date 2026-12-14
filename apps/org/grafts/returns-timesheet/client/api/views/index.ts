import type { App } from '@cella/org-ui'
import { lazy } from '@cella/org-ui'

// Its components, each fetched only by a route that draws it.
const Time = lazy(() => import('../../components/Time.svelte'))

// The graft's client side: how the work share's portion by time worked
// would divide, member by member, in the distribution's Split tab.
export const app: App = {
  name: 'returns-timesheet',
  extends: {
    distributions: { page: { blocks: [{ tab: 'split', block: Time }] } },
  },
}
