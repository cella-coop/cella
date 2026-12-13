import type { App } from '@cella/org-ui'
import { lazy } from '@cella/org-ui'

// Its components, each fetched only by a route that draws it.
const Work = lazy(() => import('../../components/Work.svelte'))

// The graft's client side: a surplus's work share, member by member, on
// the distribution's Split tab.
export const app: App = {
  name: 'payslip-returns',
  extends: {
    distributions: { page: { blocks: [{ tab: 'split', block: Work }] } },
  },
}
