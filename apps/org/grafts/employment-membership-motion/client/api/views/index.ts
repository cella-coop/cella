import type { App } from '@cella/org-ui'
import { lazy } from '@cella/org-ui'

// Its components, each fetched only by a route that draws it.
const Admission = lazy(() => import('../../components/Admission.svelte'))

// The graft's client side: on a candidate's member page, under joining,
// where their admission stands, and the proposal filled in once their
// probation is over.
export const app: App = {
  name: 'employment-membership-motion',
  extends: {
    people: { page: { blocks: [{ tab: 'membership', block: Admission }] } },
  },
}
