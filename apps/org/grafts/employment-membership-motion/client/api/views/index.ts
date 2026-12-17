import type { App } from '@cella/org-ui'
import { mounted, extend, lazy } from '@cella/org-ui'
import { people, peopleTabs } from '@cella/org-person/bindings'

// Its components, each fetched only by a route that draws it.
const Admission = lazy(() => import('../../components/Admission.svelte'))

// The graft's client side: on a candidate's member page, under joining,
// where their admission stands, and the proposal filled in once their
// probation is over.
export const app: App = mounted('employment-membership-motion', [], [
  extend(people, { page: { blocks: [{ tab: peopleTabs.membership, block: Admission }] } }),
])
