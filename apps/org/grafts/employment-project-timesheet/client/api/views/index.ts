import type { App } from '@cella/org-ui'
import { lazy } from '@cella/org-ui'

// Its components, each fetched only by a route that draws it.
const Week = lazy(() => import('../../components/Week.svelte'))

// The graft's client side: the acting worker's week behind the
// timesheets' New button, replacing the one entry the timesheet feat
// offers, logged as the grid's writes.
export const app: App = {
  name: 'employment-project-timesheet',
  extends: {
    timesheets: { create: Week },
  },
}
