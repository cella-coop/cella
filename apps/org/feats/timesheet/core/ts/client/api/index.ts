import { lazy } from '@cella/org-ui'
import type { Months } from '../../shared/models/timesheet.ts'

// What the feat shares of its client: `HoursFor`, a person's months with
// their Submit or Approve, the plug a host's socket draws with the
// person and the months the feat serves on core's people
// (architecture.md, "How a plugin acts").
export const HoursFor = lazy<{ person: string; data: Months | undefined }>(() => import('../components/HoursFor.svelte'))
