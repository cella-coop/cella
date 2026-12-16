import type { App } from '@cella/org-ui'
import { mounted, extend, lazy } from '@cella/org-ui'
import { timesheets } from '@cella/org-timesheet/bindings'

// Its components, each fetched only by a route that draws it.
const Week = lazy(() => import('../../components/Week.svelte'))

// The graft's client side: the acting worker's week behind the
// timesheets' New button, replacing the one entry the timesheet feat
// offers, logged as the grid's writes.
export const app: App = mounted('employment-project-timesheet', [], [
  extend(timesheets, { create: Week }),
])
