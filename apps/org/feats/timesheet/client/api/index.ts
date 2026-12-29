import { lazy, offer } from '@cella/org-ui'
import type { Months } from '../../shared/models/timesheet.ts'

// What the feat shares of its client: `hoursFor`, its plug, a person's
// months with their Submit or Approve, offered to a socket that draws it
// with the person and the months the feat serves on core's people; a
// plugin ties it to its host's (architecture/plugins.md, "How a plugin acts").
// Its component stays its own.
export const hoursFor = offer<{ person: string; data: Months | undefined }>(
  lazy(() => import('../components/HoursFor.svelte')),
  'Timesheets',
)

// Its collections' handles, by which another slice extends or lists them,
// never by their names (architecture/axioms.md, "IV. Composition").
export { timesheets } from './collections.ts'
